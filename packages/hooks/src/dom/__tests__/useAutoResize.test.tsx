import { render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAutoResize } from '../useAutoResize'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useAutoResize', () => {
  it('测量高度置 height:auto 导致外层滚动容器被夹小时，定高后恢复外层 scrollTop', () => {
    const { rerender } = render(<AutoResizeProbe value="line 1\nline 2" minRows={ 2 } maxRows={ 8 } />)
    const outer = screen.getByTestId('outer')
    const ta = screen.getByTestId('ta') as HTMLTextAreaElement

    mockComputedMetrics(ta, { lineHeight: 18, paddingY: 0, borderY: 0 })

    let measuredScrollHeight = 108
    Object.defineProperty(ta, 'scrollHeight', {
      configurable: true,
      get() {
        /** 模拟浏览器在 height:auto 塌陷时同步回流把外层 scrollTop 夹回 0 */
        if (ta.style.height === 'auto') outer.scrollTop = 0
        return measuredScrollHeight
      },
    })

    outer.scrollTop = 96
    rerender(<AutoResizeProbe value="line 1\nline 2\nline 3\nline 4\nline 5\nline 6" minRows={ 2 } maxRows={ 8 } />)

    expect(ta.style.height).toBe('108px')
    expect(outer.scrollTop).toBe(96)

    /** 继续增长到 7 行也不应让外层跳回 0 */
    measuredScrollHeight = 126
    outer.scrollTop = 96
    rerender(<AutoResizeProbe value="line 1..7" minRows={ 2 } maxRows={ 8 } />)

    expect(ta.style.height).toBe('126px')
    expect(outer.scrollTop).toBe(96)
  })

  it('已达 maxRows 且仍溢出时不置 height:auto；删减回 maxRows 以内后正常收缩', () => {
    const { rerender } = render(<AutoResizeProbe value="initial" minRows={ 2 } maxRows={ 8 } />)
    const outer = screen.getByTestId('outer')
    const ta = screen.getByTestId('ta') as HTMLTextAreaElement

    mockComputedMetrics(ta, { lineHeight: 18, paddingY: 0, borderY: 0 })

    Object.defineProperty(ta, 'clientHeight', { get: () => ta.offsetHeight })
    let measuredScrollHeight = 216
    const heightAssignments: string[] = []
    const origStyle = ta.style
    const origSetHeight = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'height')

    Object.defineProperty(ta, 'offsetHeight', {
      configurable: true,
      get: () => Number.parseFloat(ta.style.height) || 0,
    })
    Object.defineProperty(ta, 'scrollHeight', {
      configurable: true,
      get() {
        if (ta.style.height === 'auto') outer.scrollTop = 0
        return Math.max(ta.clientHeight, measuredScrollHeight)
      },
    })

    /** 先到达 maxRows（144px）并进入溢出滚动态 */
    outer.scrollTop = 96
    rerender(<AutoResizeProbe value="12 lines" minRows={ 2 } maxRows={ 8 } />)
    expect(ta.style.height).toBe('144px')
    expect(ta.style.overflowY).toBe('auto')
    expect(outer.scrollTop).toBe(96)

    /** 监测后续继续输入时是否再把 height 设为 auto */
    if (origSetHeight?.set) {
      vi.spyOn(origStyle, 'height', 'set').mockImplementation((val: string) => {
        heightAssignments.push(val)
        origSetHeight.set!.call(origStyle, val)
      })
    }

    measuredScrollHeight = 252
    ta.scrollTop = 72
    outer.scrollTop = 96
    rerender(<AutoResizeProbe value="14 lines" minRows={ 2 } maxRows={ 8 } />)

    expect(heightAssignments).not.toContain('auto')
    expect(ta.style.height).toBe('144px')
    expect(ta.scrollTop).toBe(72)
    expect(outer.scrollTop).toBe(96)

    /** 受控值从外部追加时，浏览器不会像键盘输入那样自动滚动 */
    ta.focus()
    measuredScrollHeight = 360
    rerender(<AutoResizeProbe value="20 lines" minRows={ 2 } maxRows={ 8 } />)
    expect(ta.scrollTop).toBeGreaterThanOrEqual(ta.scrollHeight - ta.clientHeight)
    expect(outer.scrollTop).toBe(96)

    /** 删除内容回落到 5 行（90px）时，仍能正常退出溢出并收缩高度 */
    measuredScrollHeight = 90
    rerender(<AutoResizeProbe value="5 lines" minRows={ 2 } maxRows={ 8 } />)

    expect(ta.style.height).toBe('90px')
    expect(ta.style.overflowY).toBe('hidden')
  })

  it('小数行高导致可视高度向上取整时，删除内容后仍能收缩', () => {
    const { rerender } = render(<AutoResizeProbe value="" minRows={ 2 } maxRows={ 8 } />)
    const ta = screen.getByTestId('ta') as HTMLTextAreaElement
    mockComputedMetrics(ta, { lineHeight: 18.1, paddingY: 0, borderY: 2 })

    let contentHeight = 217
    Object.defineProperties(ta, {
      offsetHeight: { get: () => Math.round(Number.parseFloat(ta.style.height)) || 20 },
      clientHeight: { get: () => ta.offsetHeight - 2 },
      scrollHeight: { get: () => Math.max(ta.clientHeight, contentHeight) },
    })

    rerender(<AutoResizeProbe value="12 lines" minRows={ 2 } maxRows={ 8 } />)
    expect(ta.clientHeight).toBe(145)
    contentHeight = 91
    rerender(<AutoResizeProbe value="5 lines" minRows={ 2 } maxRows={ 8 } />)
    expect(ta.style.height).toBe('93px')
    expect(ta.style.overflowY).toBe('hidden')
  })
})

function mockComputedMetrics(
  el: HTMLElement,
  metrics: { lineHeight: number; paddingY: number; borderY: number },
) {
  const realGetComputedStyle = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((target) => {
    const base = realGetComputedStyle(target)
    if (target !== el) return base
    return {
      ...base,
      lineHeight: `${metrics.lineHeight}px`,
      fontSize: '14px',
      paddingTop: `${metrics.paddingY / 2}px`,
      paddingBottom: `${metrics.paddingY / 2}px`,
      borderTopWidth: `${metrics.borderY / 2}px`,
      borderBottomWidth: `${metrics.borderY / 2}px`,
    } as CSSStyleDeclaration
  })
}

function AutoResizeProbe({
  value,
  minRows,
  maxRows,
}: {
  value: string
  minRows: number
  maxRows: number
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useAutoResize({
    inputRef: ref,
    autoResize: true,
    minRows,
    maxRows,
    value,
  })

  return (
    <div data-testid="outer" style={ { overflowY: 'auto', height: 400 } }>
      <textarea ref={ ref } data-testid="ta" rows={ 1 } value={ value } readOnly />
    </div>
  )
}
