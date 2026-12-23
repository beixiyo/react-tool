import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Slider } from '..'

describe('Slider 键盘交互', () => {
  it('支持上下左右方向键按步长调整数值', () => {
    const onChange = vi.fn()
    render(
      <Slider
        ariaLabel="音量"
        defaultValue={ 50 }
        step={ 5 }
        onChange={ onChange }
      />,
    )

    const handle = screen.getByRole('slider', { name: '音量' })

    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(handle.getAttribute('aria-valuenow')).toBe('45')

    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(handle.getAttribute('aria-valuenow')).toBe('50')

    fireEvent.keyDown(handle, { key: 'ArrowDown' })
    expect(handle.getAttribute('aria-valuenow')).toBe('45')

    fireEvent.keyDown(handle, { key: 'ArrowUp' })
    expect(handle.getAttribute('aria-valuenow')).toBe('50')
    expect(onChange.mock.calls.map(([value]) => value)).toEqual([45, 50, 45, 50])
  })

  it('点击轨道后聚焦将被调整的手柄', () => {
    render(<Slider ariaLabel="亮度" defaultValue={ 30 } />)

    const handle = screen.getByRole('slider', { name: '亮度' })
    const track = handle.parentElement!
    mockSliderRect(handle)

    fireEvent.mouseDown(track, { clientX: 40, clientY: 10 })

    expect(document.activeElement).toBe(handle)
    fireEvent.keyDown(handle, { key: 'ArrowUp' })
    expect(handle.getAttribute('aria-valuenow')).toBe('41')
  })

  it('范围滑块点击轨道后聚焦距离最近的手柄', () => {
    render(<Slider range defaultValue={ [20, 80] } />)

    const handles = screen.getAllByRole('slider')
    const track = handles[0].parentElement!
    mockSliderRect(handles[0])

    fireEvent.mouseDown(track, { clientX: 75, clientY: 10 })

    expect(document.activeElement).toBe(handles[1])
    fireEvent.keyDown(handles[1], { key: 'ArrowRight' })
    expect(handles.map((handle) => handle.getAttribute('aria-valuenow'))).toEqual(['20', '76'])
  })
  it('键盘与拖动完成通知不混入拖动预览或程序值更新', () => {
    const onChange = vi.fn()
    const onChangeComplete = vi.fn()
    const { rerender } = render(
      <Slider ariaLabel="播放进度" defaultValue={ 20 } onChange={ onChange } onChangeComplete={ onChangeComplete } />,
    )
    const handle = screen.getByRole('slider', { name: '播放进度' })
    const track = handle.parentElement!
    mockSliderRect(handle)

    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(onChangeComplete.mock.calls).toEqual([[21]])

    fireEvent.mouseDown(track, { clientX: 40, clientY: 10 })
    fireEvent.mouseMove(document, { clientX: 60, clientY: 10 })
    expect(onChange).toHaveBeenLastCalledWith(60)
    expect(onChangeComplete.mock.calls).toEqual([[21]])

    fireEvent.mouseUp(document)
    expect(onChangeComplete.mock.calls).toEqual([[21], [60]])

    rerender(<Slider ariaLabel="播放进度" value={ 75 } onChange={ onChange } onChangeComplete={ onChangeComplete } />)
    expect(handle.getAttribute('aria-valuenow')).toBe('75')
    expect(onChangeComplete.mock.calls).toEqual([[21], [60]])
  })
})

describe('Slider 尺寸类名', () => {
  function getParts(name: string) {
    const handle = screen.getByRole('slider', { name })
    return { handle, track: handle.parentElement! }
  }

  it('默认手柄 w-4 h-4、水平轨道 h-1、垂直轨道 w-1，与改名前一致', () => {
    render(<Slider ariaLabel="水平" />)
    const horizontal = getParts('水平')
    expect(horizontal.handle.classList.contains('w-4')).toBe(true)
    expect(horizontal.handle.classList.contains('h-4')).toBe(true)
    expect(horizontal.track.classList.contains('w-full')).toBe(true)
    expect(horizontal.track.classList.contains('h-1')).toBe(true)

    render(<Slider ariaLabel="垂直" vertical />)
    const vertical = getParts('垂直')
    expect(vertical.track.classList.contains('h-full')).toBe(true)
    expect(vertical.track.classList.contains('w-1')).toBe(true)
  })

  it('sizeClassName 覆盖手柄与轨道默认尺寸', () => {
    render(
      <Slider
        ariaLabel="新字段"
        styleConfig={ { handle: { sizeClassName: 'w-6 h-6' }, track: { sizeClassName: 'h-2' } } }
      />,
    )
    const next = getParts('新字段')
    expect(next.handle.classList.contains('w-6')).toBe(true)
    expect(next.handle.classList.contains('w-4')).toBe(false)
    expect(next.track.classList.contains('h-2')).toBe(true)
    expect(next.track.classList.contains('h-1')).toBe(false)
  })
})

describe('Slider 只读与轨道内刻度展示', () => {
  it('readOnly 模式下禁止键盘与轨道点击修改且不应用禁用灰化', () => {
    const onChange = vi.fn()
    render(
      <Slider
        readOnly
        ariaLabel="只读用量"
        value={ 60 }
        onChange={ onChange }
        tooltip={ { open: true, formatter: (val) => `${val}h` } }
        marks={ {
          10: { label: 'Free · 5 h', align: 'start' },
          90: { label: 'Premium · 20 h', align: 'end', showDot: false },
        } }
        styleConfig={ {
          marks: { dotPlacement: 'on-track' },
        } }
      />,
    )

    const handle = screen.getByRole('slider', { name: '只读用量' })
    const track = handle.parentElement!
    mockSliderRect(handle)

    expect(handle.getAttribute('aria-readonly')).toBe('true')
    expect(handle.getAttribute('tabindex')).toBe('-1')
    expect(handle.classList.contains('opacity-50')).toBe(false)
    expect(handle.classList.contains('cursor-not-allowed')).toBe(false)
    expect(screen.getByText('60h')).toBeTruthy()
    expect(screen.getByText('Free · 5 h')).toBeTruthy()
    expect(screen.getByText('Premium · 20 h')).toBeTruthy()

    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    fireEvent.mouseDown(track, { clientX: 85, clientY: 10 })
    expect(onChange).not.toHaveBeenCalled()
    expect(handle.getAttribute('aria-valuenow')).toBe('60')
  })
})

function mockSliderRect(handle: HTMLElement) {
  const slider = handle.parentElement!.parentElement!.parentElement!
  vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
    bottom: 20,
    height: 20,
    left: 0,
    right: 100,
    top: 0,
    width: 100,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  })
}
