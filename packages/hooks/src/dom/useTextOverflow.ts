import { isNum, isStr } from '@jl-org/tool'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLatestCallback } from '../memo'
import { useMutationObserver, useResizeObserver } from '../ob'

const MUTATION_OPTIONS = {
  childList: true,
  subtree: true,
  characterData: true,
  immediate: false,
} as const

/**
 * 检测文本是否溢出并提取文本内容
 *
 * @param options - 配置选项
 * @returns 返回是否溢出、文本内容和 ref
 */
export function useTextOverflow(options: UseTextOverflowOptions = {}) {
  const {
    contentRef: externalRef,
    checkVertical = false,
    checkDescendants = false,
    showAllText = false,
    children,
    deps = [],
  } = options

  /**
   * 测量元素可能被条件渲染卸载后重新挂载（如编辑态把标题行换成输入框，取消后换回）
   * 普通 ref 对象重新赋值 `.current` 不会触发渲染，下方 effect 的依赖也不含元素本身，
   * 重挂后既不会对新元素重新测量，观察器也还挂在已卸载的旧元素上，
   * 溢出状态会永远停留在卸载前的旧值。这里拦截内部 ref 的 `.current` 赋值，
   * 元素身份变化时写入 state 触发重渲染，让 effect 以新元素为依赖重新测量；
   * 外部传入的 ref 无法拦截，维持原行为
   */
  const elementRef = useRef<HTMLElement | null>(null)
  const emptyRef = useRef<HTMLElement | null>(null)
  const [element, setElement] = useState<HTMLElement | null>(null)

  const internalRef = useMemo(() => ({
    get current() {
      return elementRef.current
    },
    set current(node: HTMLElement | null) {
      if (elementRef.current === node) return
      elementRef.current = node
      setElement(node)
    },
  }), [])

  const returnRef = externalRef || internalRef

  const [isOverflowing, setIsOverflowing] = useState(false)
  const [textContent, setTextContent] = useState<string>('')
  const [tooltipContent, setTooltipContent] = useState<React.ReactNode>(null)

  const prevRef = useRef({ isOverflowing: false, textContent: '', tooltipContent: null as React.ReactNode })
  const childrenRef = useRef(children)
  childrenRef.current = children

  const checkOverflow = useLatestCallback(() => {
    const target = externalRef
      ? externalRef.current
      : element

    if (!target || showAllText) {
      const prev = prevRef.current
      if (prev.isOverflowing || prev.textContent !== '' || prev.tooltipContent !== null) {
        prevRef.current = { isOverflowing: false, textContent: '', tooltipContent: null }
        setIsOverflowing(false)
        setTextContent('')
        setTooltipContent(null)
      }
      return
    }

    const overflowTarget = findOverflowTarget(target, checkVertical, checkDescendants)
    const newIsOverflow = Boolean(overflowTarget)

    let newTextContent = ''
    let newTooltipContent: React.ReactNode = null

    if (overflowTarget) {
      newTextContent = (overflowTarget.textContent || '').trim()

      if (newTextContent) {
        newTooltipContent = newTextContent
      }
      else {
        const c = childrenRef.current
        newTooltipContent = isStr(c) || isNum(c)
          ? String(c)
          : null
      }
    }

    const prev = prevRef.current
    if (
      prev.isOverflowing === newIsOverflow
      && prev.textContent === newTextContent
      && prev.tooltipContent === newTooltipContent
    ) {
      return
    }

    prevRef.current = {
      isOverflowing: newIsOverflow,
      textContent: newTextContent,
      tooltipContent: newTooltipContent,
    }

    if (prev.isOverflowing !== newIsOverflow) setIsOverflowing(newIsOverflow)
    if (prev.textContent !== newTextContent) setTextContent(newTextContent)
    if (prev.tooltipContent !== newTooltipContent) setTooltipContent(newTooltipContent)
  })

  useEffect(() => {
    checkOverflow()

    /** 字体异步加载完成可能改变文本实际渲染宽度而不触发容器 ResizeObserver */
    if (showAllText || typeof document === 'undefined' || !document.fonts?.ready) return
    let cancelled = false
    void document.fonts.ready.then(() => {
      if (!cancelled) checkOverflow()
    })
    return () => {
      cancelled = true
    }
  }, [externalRef, element, checkVertical, checkDescendants, showAllText, ...deps])

  const observedRef = showAllText
    ? emptyRef
    : (externalRef || elementRef)

  useResizeObserver(
    showAllText
      ? []
      : [observedRef],
    checkOverflow,
  )
  useMutationObserver(observedRef, checkOverflow, MUTATION_OPTIONS)

  return {
    contentRef: returnRef as React.RefObject<HTMLElement | null>,
    isOverflowing,
    textContent,
    tooltipContent: tooltipContent || textContent || null,
  }
}

/**
 * 查找发生溢出的目标元素：优先判断根元素本身，开启 checkDescendants 时再检查内部截断后代
 */
function findOverflowTarget(
  target: HTMLElement,
  checkVertical: boolean,
  checkDescendants: boolean,
): HTMLElement | null {
  if (isElementOverflowing(target, checkVertical)) {
    return target
  }

  if (!checkDescendants) return null

  for (const el of Array.from(target.querySelectorAll<HTMLElement>('*'))) {
    if (el.clientWidth <= 0 || !isElementOverflowing(el, checkVertical)) continue
    if (!(el.textContent || '').trim()) continue

    const style = globalThis.getComputedStyle?.(el) ?? null
    if (
      !style
      || style.overflowX === 'hidden'
      || style.overflowX === 'clip'
      || style.textOverflow === 'ellipsis'
      || (checkVertical && (style.overflowY === 'hidden' || style.overflowY === 'clip'))
    ) {
      return el
    }
  }

  return null
}

function isElementOverflowing(el: HTMLElement, checkVertical: boolean) {
  if (el.scrollWidth > el.clientWidth) return true
  if (checkVertical && el.scrollHeight > el.clientHeight) return true

  return isSubpixelHorizontalOverflow(el)
}

/**
 * 亚像素水平溢出兜底
 *
 * DOM 的 `scrollWidth` / `clientWidth` 会四舍五入为整数，单行文本仅超出不足 0.5px
 * （如 56.11px vs 56px）时，Chromium CSS `truncate` 已渲染省略号，但整数比较返回 false。
 * 仅对单行不换行元素用 Range 精确测量文本宽度与内容盒宽度
 */
function isSubpixelHorizontalOverflow(el: HTMLElement): boolean {
  if (el.clientWidth <= 0 || typeof document === 'undefined' || typeof document.createRange !== 'function') {
    return false
  }

  const style = globalThis.getComputedStyle?.(el)
  if (!style || style.whiteSpace !== 'nowrap') return false

  const elRect = el.getBoundingClientRect()
  if (elRect.width <= 0) return false

  const padBorderX =
    (Number.parseFloat(style.paddingLeft) || 0)
    + (Number.parseFloat(style.paddingRight) || 0)
    + (Number.parseFloat(style.borderLeftWidth) || 0)
    + (Number.parseFloat(style.borderRightWidth) || 0)
  const contentWidth = elRect.width - padBorderX
  if (contentWidth <= 0) return false

  const range = document.createRange()
  range.selectNodeContents(el)
  const rangeWidth = range.getBoundingClientRect().width

  return rangeWidth > contentWidth + 0.01
}

export interface UseTextOverflowOptions {
  /**
   * 内容元素的 ref（如果不提供，hook 会内部创建）
   */
  contentRef?: React.RefObject<HTMLElement | null>
  /**
   * 是否检测垂直溢出（多行文本）
   * @default false
   */
  checkVertical?: boolean
  /**
   * 当目标元素自身未溢出时，是否继续检测内部带截断样式的后代元素是否溢出
   * @default false
   */
  checkDescendants?: boolean
  /**
   * 是否显示全部文本（如果为 true，则不检测溢出）
   * @default false
   */
  showAllText?: boolean
  /**
   * children 内容（用于作为 tooltip 的 fallback）
   */
  children?: React.ReactNode
  /**
   * 依赖项数组，当依赖变化时重新检测
   */
  deps?: React.DependencyList
}
