import type { RefObject } from 'react'
import { useEffect } from 'react'
import { useLatestCallback } from '../memo'

type WheelZoomTarget = HTMLElement | RefObject<HTMLElement | null> | (() => HTMLElement | null)

const WHEEL_LINE_HEIGHT = 32
const WHEEL_PAGE_HEIGHT = 400

/**
 * 将鼠标滚轮与触控板的连续缩放手势归一化为平滑缩放倍率（`factor`）
 *
 * 相比按事件次数固定加减步长，本 hook 按归一化后的像素位移做指数缩放：
 * - 鼠标滚轮单格（`deltaY ≈ 100`）与 Mac 触控板高频小幅双指滚动（如 25 次 × `4px`）产生一致的缩放幅度
 * - 自动区分双指捏合 / `Ctrl+滚轮`（`ctrlKey: true`）与普通滚轮的灵敏度
 * - 默认忽略 `deltaY === 0` 及横向占主导的触控板滑动，避免误缩放
 *
 * 传入 `target` 时会以 `passive: false` 原生监听；未传时可直接使用返回的处理器自行绑定
 * @example
 * ```tsx
 * const handleWheel = useWheelZoom(({ factor }) => {
 *   setScale((prev) => Math.max(0.1, Math.min(5, prev * factor)))
 * }, { target: containerRef })
 * ```
 */
export function useWheelZoom(
  onZoom: (ctx: WheelZoomContext) => void,
  options: UseWheelZoomOptions = {},
) {
  const {
    sensitivity = 0.0012,
    pinchSensitivity = 0.01,
    maxDelta = 120,
    ignoreHorizontal = true,
    enable = true,
    preventDefault = true,
    stopPropagation = true,
    target,
  } = options

  const handleWheel = useLatestCallback((event: WheelEvent) => {
    if (!enable) return

    if (preventDefault) event.preventDefault()
    if (stopPropagation) event.stopPropagation()

    if (event.deltaY === 0) return

    const isPinch = event.ctrlKey
    if (ignoreHorizontal && !isPinch && Math.abs(event.deltaX) > Math.abs(event.deltaY)) return

    const normalized = normalizeWheelDeltaY(event)
    const deltaY = Math.max(-maxDelta, Math.min(maxDelta, normalized))
    const factor = Math.exp(-deltaY * (isPinch
      ? pinchSensitivity
      : sensitivity))

    onZoom({
      factor,
      deltaY,
      isPinch,
      event,
    })
  })

  useEffect(() => {
    const element = resolveTarget(target)
    if (!enable || !element) return

    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', handleWheel)
    }
  }, [enable, target, handleWheel])

  return handleWheel
}

function normalizeWheelDeltaY(event: WheelEvent) {
  if (event.deltaMode === 1) return event.deltaY * WHEEL_LINE_HEIGHT
  if (event.deltaMode === 2) return event.deltaY * WHEEL_PAGE_HEIGHT
  return event.deltaY
}

function resolveTarget(target: WheelZoomTarget | null | undefined) {
  if (!target) return null
  if (typeof target === 'function') return target()
  if ('current' in target) return target.current
  return target
}

export interface WheelZoomContext {
  /** 本次事件对应的缩放倍率（`> 1` 为放大，`< 1` 为缩小） */
  factor: number
  /** 归一化并钳制后的纵向像素位移 */
  deltaY: number
  /** 是否为触控板双指捏合或 `Ctrl + 滚轮` */
  isPinch: boolean
  /** 原始 wheel 事件 */
  event: WheelEvent
}

export interface UseWheelZoomOptions {
  /**
   * 普通滚轮 / 触控板双指上下滑的缩放灵敏度（每像素指数系数）
   * @default 0.0012
   */
  sensitivity?: number
  /**
   * 触控板双指捏合（`ctrlKey: true`）的缩放灵敏度（每像素指数系数）
   * @default 0.01
   */
  pinchSensitivity?: number
  /**
   * 单次事件允许的最大归一化像素位移，用于防止极端跳变
   * @default 120
   */
  maxDelta?: number
  /**
   * 非捏合状态下是否忽略横向位移大于纵向位移的事件
   * @default true
   */
  ignoreHorizontal?: boolean
  /**
   * 是否启用
   * @default true
   */
  enable?: boolean
  /**
   * 是否阻止默认行为
   * @default true
   */
  preventDefault?: boolean
  /**
   * 是否阻止事件冒泡
   * @default true
   */
  stopPropagation?: boolean
  /** 监听目标，支持元素、Ref 或 getter；为空时不自动绑定，可使用返回的处理器自行绑定 */
  target?: WheelZoomTarget | null
}
