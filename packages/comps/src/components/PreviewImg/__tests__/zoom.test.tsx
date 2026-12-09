// @vitest-environment jsdom

/**
 * 预览图片滚轮 / 触控板缩放回归：
 * - Mac 触控板高频小幅 deltaY 应按总位移比例平滑缩放，与鼠标单格滚轮手感一致，不能按事件次数叠加
 * - 横向滑动 / deltaY=0 不误触发缩放
 * - 双指捏合（ctrlKey）与边界钳制行为正常
 */
import { act, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { PreviewImage } from '../subcomponents/PreviewImage'

function ZoomHarness({
  initialScale = 1,
  minScale,
  maxScale,
}: {
  initialScale?: number
  minScale?: number
  maxScale?: number
}) {
  const [scale, setScale] = useState(initialScale)
  return (
    <>
      <output data-testid="scale">{ scale }</output>
      <PreviewImage
        src="https://example.com/a.png"
        isDragging={ false }
        scale={ scale }
        rotation={ 0 }
        position={ { x: 0, y: 0 } }
        onScaleChange={ setScale }
        onPositionChange={ () => {} }
        onDraggingChange={ () => {} }
        insets={ { top: 0, bottom: 0, left: 0, right: 0 } }
        minScale={ minScale }
        maxScale={ maxScale }
      />
    </>
  )
}

function dispatchWheel(el: HTMLElement, init: WheelEventInit) {
  const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init })
  act(() => {
    el.dispatchEvent(event)
  })
  return event
}

describe('PreviewImage 滚轮与触控板缩放', () => {
  it('触控板高频小幅滚动与等量鼠标滚轮缩放幅度一致，不会按事件次数暴走', () => {
    const mouse = render(<ZoomHarness />)
    const mouseImg = mouse.getByAltText('Preview')
    dispatchWheel(mouseImg, { deltaY: -100 })
    const mouseScale = Number(mouse.getByTestId('scale').textContent)
    mouse.unmount()

    const trackpad = render(<ZoomHarness />)
    const trackpadImg = trackpad.getByAltText('Preview')
    for (let i = 0; i < 25; i++) {
      dispatchWheel(trackpadImg, { deltaY: -4 })
    }
    const trackpadScale = Number(trackpad.getByTestId('scale').textContent)

    expect(mouseScale).toBeGreaterThan(1.05)
    expect(mouseScale).toBeLessThan(1.25)
    expect(trackpadScale).toBeCloseTo(mouseScale, 2)
  })

  it('纯横向或横向占主导的触控板滑动不误触发缩放，且仍阻止默认行为', () => {
    const { getByAltText, getByTestId } = render(<ZoomHarness />)
    const img = getByAltText('Preview')

    const horizontalOnly = dispatchWheel(img, { deltaX: 24, deltaY: 0 })
    expect(horizontalOnly.defaultPrevented).toBe(true)
    expect(Number(getByTestId('scale').textContent)).toBe(1)

    const diagonalHorizontal = dispatchWheel(img, { deltaX: 30, deltaY: -5 })
    expect(diagonalHorizontal.defaultPrevented).toBe(true)
    expect(Number(getByTestId('scale').textContent)).toBe(1)
  })

  it('双指捏合（ctrlKey）与上下限钳制生效', () => {
    const { getByAltText, getByTestId } = render(<ZoomHarness />)
    const img = getByAltText('Preview')

    dispatchWheel(img, { deltaY: -10, ctrlKey: true })
    const pinched = Number(getByTestId('scale').textContent)
    expect(pinched).toBeGreaterThan(1.05)
    expect(pinched).toBeLessThan(1.3)

    /** 反向等量滚轮可平滑缩回，且不越过下限 0.1 / 上限 5 */
    for (let i = 0; i < 60; i++) {
      dispatchWheel(img, { deltaY: -100 })
    }
    expect(Number(getByTestId('scale').textContent)).toBe(5)

    for (let i = 0; i < 100; i++) {
      dispatchWheel(img, { deltaY: 100 })
    }
    expect(Number(getByTestId('scale').textContent)).toBe(0.1)
  })

  it('支持通过 minScale / maxScale 自定义缩放上下限', () => {
    const { getByAltText, getByTestId } = render(<ZoomHarness minScale={ 0.5 } maxScale={ 2 } />)
    const img = getByAltText('Preview')

    for (let i = 0; i < 30; i++) {
      dispatchWheel(img, { deltaY: -100 })
    }
    expect(Number(getByTestId('scale').textContent)).toBe(2)

    for (let i = 0; i < 40; i++) {
      dispatchWheel(img, { deltaY: 100 })
    }
    expect(Number(getByTestId('scale').textContent)).toBe(0.5)
  })

  it('fireEvent.wheel 兼容触发且保持与 DOM_DELTA_LINE 一致', () => {
    const { getByAltText, getByTestId } = render(<ZoomHarness />)
    const img = getByAltText('Preview')

    fireEvent.wheel(img, { deltaY: -3, deltaMode: 1 })
    const scale = Number(getByTestId('scale').textContent)
    expect(scale).toBeGreaterThan(1.05)
    expect(scale).toBeLessThan(1.25)
  })
})
