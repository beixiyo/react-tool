'use client'

import { debounce } from '@jl-org/tool'
import { useLatestCallback, useWheelZoom } from 'hooks'
import { motion, useMotionValue, useTransform } from 'motion/react'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Loading } from '../../Loading'

const DEFAULT_MIN_SCALE = 0.1
const DEFAULT_MAX_SCALE = 5

/**
 * 预览图片组件
 * 处理图片的缩放、旋转、拖动等交互
 */
export const PreviewImage = memo<PreviewImageProps>(({
  src,
  slotKey,
  loading = false,
  isDragging,
  scale,
  rotation,
  position,
  onScaleChange,
  onPositionChange,
  onDraggingChange,
  onMouseDown,
  onLoad,
  insets,
  maxWidth,
  minScale = DEFAULT_MIN_SCALE,
  maxScale = DEFAULT_MAX_SCALE,
}) => {
  const containerRef = useRef<HTMLImageElement>(null)

  /** 用于动画的值 */
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotate = useMotionValue(0)
  /** 仅用于用户交互缩放，不再叠加「进入时缩放」动画，避免切换图片时出现 scale 过渡 */
  const userScale = useMotionValue(1)

  /** 使用 ref 来跟踪是否正在用户交互（拖动或滚轮缩放） */
  const isUserInteractingRef = useRef(false)

  /** 使用 state 来跟踪交互状态，确保样式更新 */
  const [isUserInteracting, setIsUserInteracting] = useState(false)

  /** 重置交互标志的 debounced 函数 */
  const resetInteractionFlag = useCallback(
    debounce(() => {
      isUserInteractingRef.current = false
      setIsUserInteracting(false)
    }, 150),
    [],
  )

  /** 根据交互状态计算样式 */
  const imgStyle = useMemo<React.CSSProperties>(() => {
    return {
      transition: isUserInteracting
        ? 'none'
        : '.2s transform',
    }
  }, [isUserInteracting])

  /** 最终缩放：仅使用用户交互产生的缩放，不再在切换图片时做额外 scale 动画 */
  const finalScale = useTransform(userScale, (value) => value)

  /** 同步 motion values */
  useEffect(() => {
    x.set(position.x)
    y.set(position.y)
    rotate.set(rotation)
    userScale.set(scale)
  }, [position.x, position.y, rotation, scale, x, y, rotate, userScale])

  /** 处理滚轮 / 触控板缩放 */
  const handleWheel = useWheelZoom(({ factor }) => {
    const currentScale = userScale.get()
    const newScale = Math.max(minScale, Math.min(maxScale, currentScale * factor))
    if (newScale === currentScale) return

    isUserInteractingRef.current = true
    setIsUserInteracting(true)

    userScale.set(newScale)
    onScaleChange(newScale)

    /** 使用 debounce 延迟重置交互标志，确保滚轮连续操作时不会恢复动画 */
    resetInteractionFlag()
  })

  /** 处理拖动 */
  const handleDragStart = useLatestCallback(() => {
    isUserInteractingRef.current = true
    setIsUserInteracting(true)
    onDraggingChange(true)
  })

  const handleDragEnd = useLatestCallback(() => {
    onDraggingChange(false)
    /** 拖动结束后立即重置交互标志，因为拖动已经完成 */
    isUserInteractingRef.current = false
    setIsUserInteracting(false)
  })

  const handleDrag = useLatestCallback((e: MouseEvent) => {
    if (!isDragging) return

    const newPosition = {
      x: position.x + e.movementX,
      y: position.y + e.movementY,
    }
    onPositionChange(newPosition)
    x.set(newPosition.x)
    y.set(newPosition.y)
  })

  /**
   * 添加事件监听
   *
   * img 带 key（slotKey ?? src），切图会换成一个全新的节点，所以必须跟着 src 重新绑定：
   * 否则新节点上没有监听，滚轮不再被拦下、直接冒泡到遮罩变成「切图」，缩放与拖拽一起失效
   */
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    container.addEventListener('wheel', handleWheel, { passive: false })
    container.addEventListener('mousedown', handleDragStart)
    container.addEventListener('mousemove', handleDrag)
    container.addEventListener('mouseup', handleDragEnd)
    container.addEventListener('mouseleave', handleDragEnd)

    return () => {
      container.removeEventListener('wheel', handleWheel)
      container.removeEventListener('mousedown', handleDragStart)
      container.removeEventListener('mousemove', handleDrag)
      container.removeEventListener('mouseup', handleDragEnd)
      container.removeEventListener('mouseleave', handleDragEnd)
    }
  }, [src, handleWheel, handleDragStart, handleDrag, handleDragEnd])

  const stopPropagation = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
  }, [])

  /** 已经完成加载的图片不必等待 load 通知；失败的图片也可能 complete，需检查自然宽度 */
  useLayoutEffect(() => {
    const image = containerRef.current
    if (image?.complete && image.naturalWidth > 0) onLoad?.()
  }, [src, slotKey, onLoad])

  return (
    /**
     * 外层承载位移 / 缩放 / 旋转与让位，加载遮罩以它为定位参照，贴合图片并跟随拖拽缩放
     *
     * 同一 slotKey 内换源（如美化图 / 原图切换）复用同一节点：不重播淡入，
     * 浏览器在新图解码前继续显示旧图，避免闪烁
     */
    <motion.div
      key={ slotKey ?? src }
      initial={ { opacity: 0 } }
      animate={ { opacity: 1 } }
      /** 退出时也只做透明度动画，避免额外的缩放效果 */
      exit={ { opacity: 0 } }
      transition={ { duration: 0.3 } }
      style={ {
        x,
        y,
        rotate,
        scale: finalScale, // 使用组合后的 scale（初始动画 + 用户操作）
        /**
         * 让出四周被工具栏 / 缩略图占用的空间：
         * 把居中位置往让出的反方向平移一半，图片就落在剩余区间的正中
         */
        marginTop: insets.top - insets.bottom,
        marginLeft: insets.left - insets.right,
        ...imgStyle,
      } }
      className="relative"
    >
      <img
        ref={ containerRef }
        onClick={ stopPropagation }
        onMouseDown={ onMouseDown }
        onLoad={ onLoad }
        style={ {
          /**
           * 先从可用尺寸里减掉让位空间
           * 外部配置了 maxWidth 时与可用空间取小值，窄视口下仍以让位结果为准
           */
          maxWidth: maxWidth != null
            ? `min(${maxWidth}px, max(0px, calc(100vw - ${insets.left + insets.right}px)))`
            : `max(0px, calc(100vw - ${insets.left + insets.right}px))`,
          maxHeight: `max(0px, calc(100vh - ${insets.top + insets.bottom}px))`,
          cursor: isDragging
            ? 'grabbing'
            : 'grab',
        } }
        src={ src }
        draggable={ false }
        alt="Preview"
        className="block object-contain"
      />

      { /* 加载遮罩：绝对定位贴合图片区域，不拦截指针，拖拽 / 滚轮仍落到图片上 */ }
      { loading && (
        <Loading
          size={ 32 }
          className="pointer-events-none"
        />
      ) }
    </motion.div>
  )
})

PreviewImage.displayName = 'PreviewImage'

export interface PreviewImageProps {
  /**
   * 图片URL
   */
  src: string
  /**
   * 图片槽位标识；不传时以 `src` 作为标识。槽位不变而 `src` 变化时视为原地换源，
   * 不重新挂载 img、不重播淡入动画
   */
  slotKey?: string | number
  /**
   * 是否在图片上叠加载遮罩（如原地换源后新图仍在加载）
   * @default false
   */
  loading?: boolean
  /**
   * 是否正在拖动
   */
  isDragging: boolean
  /**
   * 缩放值
   */
  scale: number
  /**
   * 旋转角度
   */
  rotation: number
  /**
   * 位置偏移
   */
  position: { x: number; y: number }
  /**
   * 缩放值变化回调
   */
  onScaleChange: (scale: number) => void
  /**
   * 位置变化回调
   */
  onPositionChange: (position: { x: number; y: number }) => void
  /**
   * 拖动状态变化回调
   */
  onDraggingChange: (isDragging: boolean) => void
  /** 图片按下时通知预览层 */
  onMouseDown?: React.MouseEventHandler<HTMLImageElement>
  /**
   * 当前图片加载完成回调；切换图片（`src` 变化）后再次触发
   */
  onLoad?: () => void
  /**
   * 四周需要让出的空间（像素），用于避开工具栏、缩略图列表与视口边距
   */
  insets: PreviewImageInsets
  /**
   * 图片基准显示的最大宽度（px），实际生效值为它与视口可用宽度的较小者
   * 不传则只受视口可用宽度约束
   */
  maxWidth?: number
  /**
   * 滚轮 / 触控板缩放的最小倍率
   * @default 0.1
   */
  minScale?: number
  /**
   * 滚轮 / 触控板缩放的最大倍率
   * @default 5
   */
  maxScale?: number
}

export interface PreviewImageInsets {
  top: number
  bottom: number
  left: number
  right: number
}
