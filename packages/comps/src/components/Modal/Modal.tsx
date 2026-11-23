'use client'

import { useLatestCallback, useLatestRef, useTheme } from 'hooks'
import { AnimatePresence, motion } from 'motion/react'
import { memo, useEffect, useId, useImperativeHandle, useRef, useState } from 'react'
import type { MemoExoticComponent } from 'react'
import { cn } from 'utils'
import { DATA_ATTR } from '../../constants/dataAttributes'
import { Z } from '../../constants/z-index'
import { KeyboardLayerHostContext } from '../../hooks/useKeyboardLayerHost'
import { MOTION_TRANSITIONS } from '../Animate'
import { CloseBtn } from '../CloseBtn'
import { Mask } from '../Mask'
import { SafePortal } from '../SafePortal'
import { variantStyles } from './constants'
import { useModalFocus } from './hooks/useModalFocus'
import { useModalStack } from './hooks/useModalStack'
import { extendModal } from './subcomponents/extendModal'
import { Footer } from './subcomponents/Footer'
import { Header } from './subcomponents/Header'
import type { ModalProps, ModelType } from './types'

const InnerModal = ({ ref, ...props }: ModalProps) => {
  const [theme] = useTheme()
  const {
    width = 400,
    height,
    minWidth = 400,
    minHeight,
    autoHeight = false,

    open: openProp,
    onClose: onCloseProp,
    onOpenChange,
    onExitComplete,
    onOk,
    closeOnOk = true,

    zIndex: zIndexProp,
    titleText,
    titleAlign,
    showIcon,
    okText = 'OK',
    cancelText = 'Cancel',
    okLoading = false,
    cancelLoading = false,
    cancelButtonProps,
    okButtonProps,

    header,
    footer,

    children,
    className,
    style,
    variant = 'default',
    fixedCloseBtn,
    innerCloseBtn,

    maskClassName,
    headerClassName,
    headerStyle,

    bodyClassName,
    bodyStyle,

    footerClassName,
    footerStyle,

    clickOutsideClose = false,
    onBackdropCloseRequested,
    escToClose = true,
    closeOnCloseAll = true,
    enterToConfirm = true,
    center = true,
    bordered = theme !== 'light',
    ariaLabel,
    ariaLabelledby,
  } = props
  const variantStyle = variantStyles[variant]
  /** 是否提供了有效宽度：区分 undefined 与 0/''，决定走 style.width 还是兜底类 */
  const hasWidth = width != null && width !== ''
  /** 没有显式给高度时，默认按内容自适应 */
  const shouldAutoHeight = autoHeight || height == null
  const resolvedMinHeight = minHeight ?? (shouldAutoHeight
    ? 0
    : 182)
  const requestedOpen = openProp ?? false
  const [open, setOpen] = useState(requestedOpen)

  /** 用户发起的关闭请求（Esc / 关闭按钮 / 遮罩 / 确认落定）统一走这里，同时通知 onOpenChange */
  const hasCloseHandler = !!onCloseProp || !!onOpenChange
  const requestClose = useLatestCallback(() => {
    onCloseProp?.()
    onOpenChange?.(false)
  })
  const onClose = hasCloseHandler
    ? requestClose
    : undefined
  /** 异步 `onOk` 在飞：确认按钮转 loading、Enter 与再次点击都不重复提交 */
  const [okPending, setOkPending] = useState(false)
  const okBusy = okLoading || okPending

  /**
   * 异步 `onOk` 落定时要用最新的宿主状态：点击那一刻的闭包可能已经过期
   * （宿主换了 `onClose`，或用户中途关掉了弹窗）
   *
   * 「还开着吗」要 prop 与内部状态同时成立：宿主从非离散事件（定时器、消息回调）翻
   * `open` 时，把它同步进内部 `open` 的是 passive effect，会比这次 commit 晚一拍，
   * 只看 `open` 会在这段窗口里把已经关掉的弹窗当成还开着；而 `hide()` 只改内部 `open`，
   * 也不能只看 prop
   */
  const settleRef = useLatestRef({ open: requestedOpen && open, onClose, closeOnOk })

  /**
   * 确认的唯一出口，声明式与命令式共用
   *
   * 早先只有命令式包装（`extendModal`）管 loading 与自动关闭，声明式 `<Modal>` 的确认按钮
   * 就是裸 `onClick={ onOk }`：同一个 prop 两套语义，业务层每处都得自己再写一遍
   * 「await、转 loading、成功后 onClose」，漏写就是「动作跑完了、弹窗还杵着」
   *
   * 不传参调用：直接把它接到按钮 `onClick` 会把 MouseEvent 塞进第一个参数，
   * 带默认参数的 `confirmDelete(createNext = false)` 这类回调会被事件对象误当成 true
   *
   * 同步抛出的异常不拦：这里没有状态要收拾（`okPending` 还没置起来），拦下来一样是
   * 「保持打开」，只是把 `onOk` 里的编程错误吞成一条日志，让它照常冒泡到错误上报
   */
  const handleOk = useLatestCallback(() => {
    if (okBusy) return

    const settle = (result: unknown) => {
      const { open: stillOpen, onClose: latestClose, closeOnOk: shouldClose } = settleRef.current
      /** 落定前弹窗已经被关掉（异步 onOk 在飞时按了 Esc）：这次自动关闭不该再通知一遍宿主 */
      if (!stillOpen) return

      if (result !== false && shouldClose) latestClose?.()
    }

    const result = onOk?.()
    if (!isPromiseLike(result)) {
      settle(result)
      return
    }

    setOkPending(true)
    result.then(
      (value) => {
        setOkPending(false)
        settle(value)
      },
      (err) => {
        setOkPending(false)
        console.error('[Modal] onOk rejected:', err)
      },
    )
  })

  /**
   * 接入全局栈：自增 z-index、栈顶感知、仅栈顶响应 ESC
   *
   * 批量关闭默认沿用 Esc 判据，宿主可独立拒绝程序批量关闭，保留真实 Esc
   */
  const { zIndex: autoZIndex, isTop } = useModalStack({
    open,
    zIndex: zIndexProp,
    requestClose: escToClose && closeOnCloseAll
      ? onClose
      : undefined,
  })
  /** 用户显式传入的 zIndex 优先；否则用栈分配的递增值，未就绪时回退到基础层级 */
  const zIndex = zIndexProp ?? autoZIndex ?? Z.modal
  const modalRef = useRef<HTMLDivElement>(null)
  const maskRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  /**
   * 未传 titleText 时仍显示 i18n 的默认标题（保持原有可见 UI），
   * 但默认标题只是占位：调用方给了 ariaLabel 时以 ariaLabel 作为可访问名
   */
  const resolvedTitleText = titleText ?? 'Modal Title'
  const titleAsName = header === undefined && !!resolvedTitleText && (titleText !== undefined || !ariaLabel)
  const dialogLabelledby = ariaLabelledby ?? (titleAsName
    ? titleId
    : undefined)
  /**
   * Enter 只在「有东西可确认」时接管：宿主给了 `onOk`，或默认页脚里渲染着确认按钮
   *
   * 早先无条件挂 `handleOk`，它对没有 `onOk` 的弹窗一样会按 `closeOnOk` 自动关闭：
   * `footer={ null }` 且自带 `<form>` 的宿主在输入框里按 Enter，事件先在这里被
   * preventDefault，浏览器的隐式提交没了，弹窗反而被当成「确认」关掉
   */
  const hasEnterConfirmTarget = !!onOk || footer === undefined
  const handleModalKeyDown = useModalFocus({
    open,
    containerRef: modalRef,
    focusScopeRef: maskRef,
    priority: zIndex,
    isTop,
    onClose,
    onOk: hasEnterConfirmTarget
      ? handleOk
      : undefined,
    escToClose,
    enterToConfirm,
    confirmDisabled: okBusy || !!okButtonProps?.disabled || !!okButtonProps?.loading,
  })
  const fixedCloseBtnConfig = typeof fixedCloseBtn === 'object'
    ? fixedCloseBtn
    : {}
  const {
    variant: fixedCloseBtnVariant,
    className: fixedCloseBtnClassName,
    size: fixedCloseBtnSize,
    ...fixedCloseBtnProps
  } = fixedCloseBtnConfig
  const innerCloseBtnConfig = typeof innerCloseBtn === 'object'
    ? innerCloseBtn
    : {}
  const {
    variant: innerCloseBtnVariant,
    className: innerCloseBtnClassName,
    size: innerCloseBtnSize,
    ...innerCloseBtnProps
  } = innerCloseBtnConfig
  const showFixedCloseBtn = !!fixedCloseBtn
  const showInnerCloseBtn = !!innerCloseBtn

  useEffect(() => {
    setOpen(requestedOpen)
  }, [requestedOpen])

  /**
   * Ref
   */
  useImperativeHandle(ref, () => ({
    hide: () => {
      setOpen(false)
    },
  }))

  const ModalContent = (
    <AnimatePresence onExitComplete={ onExitComplete }>
      { open && (
        <Mask
          ref={ maskRef }
          { ...{ [DATA_ATTR.modal.top]: isTop } }
          /** 键盘处理挂在焦点范围（遮罩）上：fixed 关闭按钮是 dialog 的兄弟节点，挂 dialog 会漏掉它 */
          onKeyDown={ handleModalKeyDown }
          style={ {
            zIndex,
            ...(!isTop
              ? { backgroundColor: 'transparent' }
              : {}),
          } }
          className={ cn(
            'fixed',
            !center && 'items-start! pt-16',
            maskClassName,
          ) }
        >
          { showFixedCloseBtn && (
            <CloseBtn
              { ...fixedCloseBtnProps }
              onClick={ onClose }
              mode="fixed"
              variant={ fixedCloseBtnVariant ?? 'filled' }
              className={ cn('z-modal right-4 top-4', fixedCloseBtnClassName) }
              size={ fixedCloseBtnSize ?? 'xl' }
            />
          ) }

          <div
            onClickCapture={ clickOutsideClose && onBackdropCloseRequested
              ? () => {
                try {
                  void Promise.resolve(onBackdropCloseRequested()).catch(() => {})
                }
                catch { /* 可选观察失败仍继续原遮罩onClick。 */ }
              }
              : undefined }
            onClick={ clickOutsideClose
              ? onClose
              : undefined }
            className="fixed inset-0"
            aria-hidden="true"
          >
          </div>

          <motion.div
            ref={ modalRef }
            role="dialog"
            aria-modal="true"
            aria-label={ dialogLabelledby
              ? undefined
              : ariaLabel }
            aria-labelledby={ dialogLabelledby }
            tabIndex={ -1 }
            className={ cn(
              'relative flex flex-col max-h-[90vh] rounded-[20px] bg-background text-text',
              theme === 'light' && 'shadow-card',
              bordered && 'border border-border',
              shouldAutoHeight && 'h-fit',
              /** 仅在未提供有效宽度时使用兜底类，避免与下方 style.width 语义冲突（区分 undefined 与 0/''） */
              !hasWidth && 'w-[calc(100vw-2rem)] max-w-2xl',
              'mx-auto',
              variantStyle.bg,
              variantStyle.border,
            ) }
            style={ {
              ...(hasWidth
                ? { width }
                : {}),
              minWidth: `${minWidth}px`,
              minHeight: `${resolvedMinHeight}px`,
              height: shouldAutoHeight
                ? undefined
                : height,
              ...style,
            } }
            initial={ { scale: 0.5, opacity: 0 } }
            animate={ { scale: 1, opacity: 1 } }
            exit={ { scale: 0.5, opacity: 0 } }
            transition={ MOTION_TRANSITIONS.smoothTimed }
          >
            { showInnerCloseBtn && (
              <CloseBtn
                { ...innerCloseBtnProps }
                onClick={ onClose }
                mode="absolute"
                variant={ innerCloseBtnVariant ?? 'default' }
                className={ cn('right-4 top-3 z-1', innerCloseBtnClassName) }
                size={ innerCloseBtnSize ?? 'lg' }
              />
            ) }

            <div
              className={ cn(
                shouldAutoHeight
                  ? 'flex-none flex flex-col gap-4 px-6 pb-6 pt-6'
                  : 'flex-1 min-h-0 flex flex-col gap-4 px-6 pb-6 pt-6',
                className,
              ) }
            >
              { header === null
                ? null
                : header === undefined
                ? (
                  <Header
                    variant={ variant }
                    titleText={ resolvedTitleText }
                    titleAlign={ titleAlign }
                    showIcon={ showIcon }
                    titleId={ titleId }
                    header={ header }
                    headerClassName={ headerClassName }
                    headerStyle={ headerStyle }
                  />
                )
                : header }

              <div
                className={ cn(
                  `overflow-y-auto overflow-x-hidden flex-1 text-sm leading-5.5`,
                  bodyClassName,
                ) }
                style={ bodyStyle }
              >
                { children }
              </div>

              { footer === null
                ? null
                : footer === undefined
                ? (
                  <Footer
                    open={ open }
                    variant={ variant }
                    onClose={ onClose }
                    onOk={ handleOk }
                    okText={ okText }
                    cancelText={ cancelText }
                    okLoading={ okBusy }
                    cancelLoading={ cancelLoading }
                    cancelButtonProps={ cancelButtonProps }
                    okButtonProps={ okButtonProps }
                    footer={ footer }
                    footerClassName={ footerClassName }
                    footerStyle={ footerStyle }
                  />
                )
                : footer }
            </div>
          </motion.div>
        </Mask>
      ) }
    </AnimatePresence>
  )

  /**
   * 把自己的键盘优先级交给上下文：弹窗里不走 Portal 的下拉 / 面板据此抬到弹窗之上，
   * 否则它们开着时按 Esc 关掉的是整个弹窗（见 `useNestedLayerPriority`）
   */
  return (
    <SafePortal>
      <KeyboardLayerHostContext.Provider value={ zIndex }>
        { ModalContent }
      </KeyboardLayerHostContext.Provider>
    </SafePortal>
  )
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return !!value && typeof (value as PromiseLike<unknown>).then === 'function'
}

export const Modal = memo<ModalProps>(InnerModal) as unknown as ModelType<MemoExoticComponent<typeof InnerModal>>
Modal.displayName = 'Modal'

extendModal()
