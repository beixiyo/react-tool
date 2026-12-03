import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from '../Button'

function spyTextOverflow(scrollWidth: number, clientWidth: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scrollWidth)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(clientWidth)
}

describe('Button overflowTooltip', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('默认开启：文案未溢出时不弹出 Tooltip 且不增加外层 div 包裹', () => {
    spyTextOverflow(80, 140)
    const { container } = render(<Button>检查更新</Button>)
    const button = screen.getByRole('button', { name: '检查更新' })

    expect(container.firstElementChild).toBe(button)
    fireEvent.mouseEnter(button)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('默认开启：文案溢出时悬停按钮任意位置自动弹出完整文本 Tooltip', () => {
    spyTextOverflow(220, 140)
    const { container } = render(
      <Button className="w-[172px]">Buscar actualizaciones</Button>,
    )
    const button = screen.getByRole('button', { name: 'Buscar actualizaciones' })
    expect(container.firstElementChild).toBe(button)

    fireEvent.mouseEnter(button)
    expect(screen.getByRole('tooltip').textContent).toContain('Buscar actualizaciones')

    fireEvent.mouseLeave(button)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('overflowTooltip={false} 时即使溢出也不弹出 Tooltip', () => {
    spyTextOverflow(220, 140)
    render(
      <Button overflowTooltip={ false } className="w-[172px]">
        Buscar actualizaciones
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Buscar actualizaciones' })

    fireEvent.mouseEnter(button)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('显式传入 tooltip 时优先展示显式 tooltip，不覆盖为溢出文案', () => {
    spyTextOverflow(220, 140)
    render(
      <Button tooltip="自定义说明" className="w-[172px]">
        Buscar actualizaciones
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Buscar actualizaciones' })
    fireEvent.mouseEnter(button.parentElement!)
    expect(screen.getByRole('tooltip').textContent).toContain('自定义说明')
  })

  it('复杂子节点内部存在截断文本溢出时也能自动弹出完整文本 Tooltip', () => {
    spyTextOverflow(220, 140)
    render(
      <Button className="w-[172px]">
        <span className="truncate">Rechercher des mises à jour</span>
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Rechercher des mises à jour' })
    fireEvent.mouseEnter(button)
    expect(screen.getByRole('tooltip').textContent).toContain('Rechercher des mises à jour')
  })
})
