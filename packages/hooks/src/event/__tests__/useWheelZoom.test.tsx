import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useWheelZoom } from '../useWheelZoom'

function wheel(el: HTMLElement, init: WheelEventInit) {
  const event = new WheelEvent('wheel', { cancelable: true, bubbles: true, ...init })
  el.dispatchEvent(event)
  return event
}

describe('useWheelZoom', () => {
  let el: HTMLDivElement

  beforeEach(() => {
    el = document.createElement('div')
    document.body.appendChild(el)
  })

  afterEach(() => {
    el.remove()
  })

  it('累计等量位移时，触控板高频小 delta 与鼠标单格滚轮产生一致倍率', () => {
    let mouseScale = 1
    const mouseHook = renderHook(() =>
      useWheelZoom(({ factor }) => {
        mouseScale *= factor
      }, { target: el }),
    )
    wheel(el, { deltaY: -100 })
    mouseHook.unmount()

    let trackpadScale = 1
    renderHook(() =>
      useWheelZoom(({ factor }) => {
        trackpadScale *= factor
      }, { target: el }),
    )
    for (let i = 0; i < 25; i++) {
      wheel(el, { deltaY: -4 })
    }

    expect(mouseScale).toBeCloseTo(Math.exp(100 * 0.0012), 5)
    expect(trackpadScale).toBeCloseTo(mouseScale, 5)
  })

  it('区分双指捏合（ctrlKey）灵敏度并对单次极端位移做钳制', () => {
    const onZoom = vi.fn()
    renderHook(() => useWheelZoom(onZoom, { target: el, maxDelta: 120 }))

    wheel(el, { deltaY: -10, ctrlKey: true })
    expect(onZoom).toHaveBeenLastCalledWith(expect.objectContaining({
      isPinch: true,
      deltaY: -10,
      factor: Math.exp(10 * 0.01),
    }))

    wheel(el, { deltaY: -500 })
    expect(onZoom).toHaveBeenLastCalledWith(expect.objectContaining({
      isPinch: false,
      deltaY: -120,
      factor: Math.exp(120 * 0.0012),
    }))
  })

  it('忽略 deltaY=0 与横向占主导的非捏合事件，并支持 deltaMode 归一化与禁用开关', () => {
    const onZoom = vi.fn()
    const { rerender } = renderHook(
      ({ enable }) => useWheelZoom(onZoom, { target: el, enable }),
      { initialProps: { enable: true } },
    )

    const hOnly = wheel(el, { deltaX: 20, deltaY: 0 })
    expect(hOnly.defaultPrevented).toBe(true)
    wheel(el, { deltaX: 30, deltaY: -5 })
    expect(onZoom).not.toHaveBeenCalled()

    wheel(el, { deltaY: -3, deltaMode: 1 })
    expect(onZoom).toHaveBeenCalledTimes(1)
    expect(onZoom.mock.calls[0][0].deltaY).toBe(-96)

    rerender({ enable: false })
    const disabledEvt = wheel(el, { deltaY: -100 })
    expect(disabledEvt.defaultPrevented).toBe(false)
    expect(onZoom).toHaveBeenCalledTimes(1)
  })
})
