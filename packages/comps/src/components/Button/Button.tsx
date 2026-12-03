'use client'

import { isNum, isObj, isStr } from '@jl-org/tool'
import { useComposedRef, useTextOverflow } from 'hooks'
import { Children, isValidElement, memo } from 'react'
import { cn } from 'utils'
import { DATA_ATTR } from '../../constants/dataAttributes'
import { CONTROL_NUMERIC_RATIO } from '../../utils/controlSizes'
import { getRoundedRadius } from '../../utils/roundedUtils'
import { AuroraGlow } from '../AuroraGlow'
import { LoadingIcon } from '../Loading'
import { Slot } from '../Slot'
import type { TooltipProps } from '../Tooltip'
import { Tooltip } from '../Tooltip'
import { getDefaultStyles, getIconButtonStyles, getNeumorphicStyles } from './styles'
import { useButtonGroup } from './subcomponents/ButtonGroupContext'
import type { ButtonProps } from './types'

/** 判断 tooltip 是否为 TooltipProps 对象（而非 ReactNode） */
function isTooltipProps(
  tooltip: NonNullable<ButtonProps['tooltip']>,
): tooltip is Omit<TooltipProps, 'children'> {
  return isObj(tooltip) && !isValidElement(tooltip)
}

/**
 * 数字 size 时加载图标相对按钮高度的比例
 */
const LOADING_ICON_RATIO = 0.6

const defaultProps: ButtonProps = {
  iconOnly: false,
  loading: false,
  disabled: false,
  designStyle: 'default',
  variant: 'default',
  size: 'md',
  rounded: 'xl',
  block: false,
  overflowTooltip: true,
}

const InnerButton = ({ ref, ...props }: ButtonProps) => {
  const newProps = {
    ...defaultProps,
    ...props,
  } as ButtonProps

  const {
    children,
    variant,
    size,
    rounded,
    block,
    leftIcon,
    loadingText,
    rightIcon,
    className,
    iconClassName,
    disabled,
    loading,
    asChild,
    onClick,
    iconOnly,
    designStyle,
    bordered: _bordered,
    as: Component = 'button',
    tooltip,
    overflowTooltip,
    name,
    glow,
    glowProps,
    ...rest
  } = newProps

  /** 从 ButtonGroup Context 获取状态 */
  const buttonGroupContext = useButtonGroup()
  const isInButtonGroup = !!buttonGroupContext
  const isGroupActive = isInButtonGroup && name && buttonGroupContext.active === name
  const noChild = Children.toArray(children).length <= 0 || iconOnly
  const isInteractiveDisabled = Boolean(disabled || loading)

  /** 显式 tooltip 优先；纯图标 / ButtonGroup / asChild / 显式关闭时不启用溢出提示 */
  const overflowEnabled = !tooltip
    && overflowTooltip !== false
    && !noChild
    && !asChild
    && !isInButtonGroup

  const activeTextContent = loading && !iconOnly && loadingText
    ? loadingText
    : children
  const isPlainText = isStr(activeTextContent) || isNum(activeTextContent)
  const allowsWrap = isStr(className) && /\bwhitespace-(?:normal|pre|pre-wrap|break-spaces)\b/.test(className)
  const shouldTruncatePlainText = overflowEnabled && isPlainText && !allowsWrap

  /** 获取设计风格对应的样式 */
  const getStylesByDesign = () => {
    switch (designStyle) {
      case 'neumorphic':
        return getNeumorphicStyles(newProps)
      case 'default':
      default:
        return getDefaultStyles(newProps)
    }
  }

  /** 获取尺寸相关的样式 */
  const getNumericSizeStyles = () => {
    if (isNum(size)) {
      return {
        className: undefined,
        style: {
          height: `${size}px`,
          minHeight: `${size}px`,
          paddingLeft: `${size * CONTROL_NUMERIC_RATIO}px`,
          paddingRight: `${size * CONTROL_NUMERIC_RATIO}px`,
          fontSize: `${size * CONTROL_NUMERIC_RATIO}px`,
        },
      }
    }
    return {
      className: undefined,
      style: undefined,
    }
  }

  const sizeStyles = getNumericSizeStyles()

  /** 图标按钮的尺寸样式 */
  const iconButtonSize = noChild
    ? (isNum(size)
      ? undefined
      : getIconButtonStyles(size!))
    : ''

  /** 在 ButtonGroup 中的样式 */
  const groupStyles = isInButtonGroup
    ? cn(
      'relative z-10 flex items-center justify-center px-3 py-1.5',
      isGroupActive
        ? 'text-button3'
        : 'text-text',
    )
    : ''

  /** 最终的按钮样式 */
  const buttonStyles = cn(
    /** 如果在 ButtonGroup 中，使用组样式，否则使用默认样式 */
    isInButtonGroup
      ? groupStyles
      : getStylesByDesign(),
    /** 使用 w-full 保持宽度充满，但不覆盖默认的 inline-flex，从而保持垂直居中 */
    !isInButtonGroup && block && 'w-full',
    !isInButtonGroup && noChild && [iconButtonSize, 'p-0'],
    sizeStyles.className,
    disabled || loading
      ? 'cursor-not-allowed'
      : 'cursor-pointer',
    className,
  )

  /** 处理点击事件 */
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (loading || disabled) {
      e.preventDefault()
      return
    }

    /** 如果在 ButtonGroup 中且有 name，调用 Context 的 onChange */
    if (isInButtonGroup && name && buttonGroupContext.onChange) {
      buttonGroupContext.onChange(name)
    }

    onClick?.(e)
  }

  const { setRef, elementRef } = useComposedRef({
    ref,
    onMounted: (node: HTMLButtonElement | null) => {
      if (isInButtonGroup && name) {
        buttonGroupContext.register?.(name, node)
      }
    },
    onUnmounted: () => {
      if (isInButtonGroup && name) {
        buttonGroupContext.unregister?.(name)
      }
    },
  })

  const {
    contentRef: textRef,
    isOverflowing,
    textContent: overflowTextContent,
    tooltipContent: overflowTooltipContent,
  } = useTextOverflow({
    contentRef: shouldTruncatePlainText
      ? undefined
      : elementRef,
    children: activeTextContent,
    showAllText: !overflowEnabled,
    checkDescendants: !shouldTruncatePlainText,
    deps: [activeTextContent, shouldTruncatePlainText],
  })
  const overflowText = isStr(overflowTooltipContent)
    ? overflowTooltipContent
    : overflowTextContent

  /** 获取按钮内容 */
  const renderLabel = (content: React.ReactNode) => {
    if (!shouldTruncatePlainText) return content
    return (
      <span ref={ textRef } className="min-w-0 truncate">
        { content }
      </span>
    )
  }

  const getButtonContent = () => {
    /** 基础颜色判断：primary 以外的语义色通常文字是白色的 */
    const isSemanticVariant = ['success', 'warning', 'danger', 'info'].includes(variant!)
    const color = (variant === 'primary' || isSemanticVariant)
      ? 'white'
      : undefined

    if (loading) {
      /** 计算 LoadingIcon 的 size */
      const loadingIconSize = isNum(size)
        ? size * LOADING_ICON_RATIO
        : size === 'lg'
        ? 'md'
        : 'sm'

      return (
        <div className="flex min-w-0 items-center justify-center gap-2">
          <LoadingIcon
            size={ loadingIconSize }
            gradient={ {
              to: variant === 'primary'
                ? 'currentColor'
                : color,
            } }
          />
          { renderLabel(
            !iconOnly && loadingText
              ? loadingText
              : children,
          ) }
        </div>
      )
    }

    if (noChild && (leftIcon || rightIcon)) {
      return leftIcon || rightIcon
    }

    return (
      <>
        { leftIcon && (
          <span className={ cn('mr-2 shrink-0', noChild && 'mr-0', iconClassName) }>
            { leftIcon }
          </span>
        ) }
        { renderLabel(children) }
        { rightIcon && (
          <span className={ cn('ml-2 shrink-0', noChild && 'ml-0', iconClassName) }>
            { rightIcon }
          </span>
        ) }
      </>
    )
  }

  const finalProps = {
    ref: setRef as any,
    className: buttonStyles,
    style: {
      ...sizeStyles.style,
      transition: isInButtonGroup
        ? 'none'
        : 'all 0.3s',
      ...rest.style,
    },
    disabled: isInteractiveDisabled,
    onClick: handleClick,
    /** 在 ButtonGroup 中添加 data 属性以便定位 */
    ...(isInButtonGroup && name
      ? { [DATA_ATTR.button.name]: name }
      : {}),
    ...rest,
    ...(isInteractiveDisabled && overflowEnabled && isOverflowing && overflowText && rest.title === undefined
      ? { title: overflowText }
      : {}),
    ...(isInButtonGroup && name
      ? {
        'aria-pressed': Boolean(isGroupActive),
        [DATA_ATTR.selected]: Boolean(isGroupActive),
      }
      : {}),
  }

  /** 触发元素，根据 asChild 决定是 Slot 还是普通按钮 */
  const triggerElement = asChild
    ? (
      <Slot
        { ...finalProps }
      >
        { children }
      </Slot>
    )
    : (
      <Component
        { ...finalProps }
      >
        { getButtonContent() }
      </Component>
    )

  /**
   * Tooltip 装配：
   * - 显式传入 `tooltip`：沿用原包裹模式（兼容禁用态与既有布局）
   * - 自动溢出提示：始终使用 `asChild` 保持 DOM 树结构恒定，避免 `disabled` / `loading` / 溢出态切换时
   *   卸载重建 `<button>` 丢失焦点或 DOM 引用，同时零额外 `<div>` 不破坏 flex / grid / w-full 布局；
   *   原生 `<button disabled>` 不派发 mouseenter，禁用态溢出已通过 `title` 兜底展示完整文案
   */
  let result = triggerElement
  if (tooltip) {
    const tooltipProps: Omit<TooltipProps, 'children'> = isTooltipProps(tooltip)
      ? tooltip
      : { content: tooltip }

    result = (
      <Tooltip { ...tooltipProps }>
        { triggerElement }
      </Tooltip>
    )
  }
  else if (overflowEnabled) {
    const customOverflowProps = isObj(overflowTooltip)
      ? overflowTooltip
      : undefined
    const overflowTooltipProps: Omit<TooltipProps, 'children'> = {
      content: overflowText,
      ...customOverflowProps,
    }
    const showOverflowTooltip = isOverflowing && Boolean(overflowTooltipProps.content)

    result = (
      <Tooltip
        asChild
        { ...overflowTooltipProps }
        disabled={ !showOverflowTooltip || isInteractiveDisabled || Boolean(customOverflowProps?.disabled) }
      >
        { triggerElement }
      </Tooltip>
    )
  }

  /** 开启辉光时，用 AuroraGlow 作为最外层包裹（ButtonGroup 内不启用，避免干扰组内布局） */
  if (glow && !isInButtonGroup) {
    return (
      <AuroraGlow radius={ getRoundedRadius(rounded) } { ...glowProps }>
        { result }
      </AuroraGlow>
    )
  }

  return result
}

InnerButton.displayName = 'Button'

/**
 * ## 新拟态风格按钮建议
 * - 浅色模式背景色建议：#e8e8e8
 * - 深色模式背景色建议：#262626 neutral-800
 */
export const Button = memo(InnerButton)
