import { act, fireEvent, render, screen } from '@testing-library/react'
import { THEME_KEY } from 'config'
import { applyThemeToElement } from 'utils/theme'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setHTMLTheme, toggleTheme } from '../theme'
import { useChangeTheme, useTheme } from '../useTheme'

function ThemeProbe({ sync = false }: { sync?: boolean }) {
  const [theme, setTheme] = useTheme({ sync })
  return <button onClick={ () => setTheme() }>{ theme }</button>
}

function ChangeThemeProbe(props: { onDark: VoidFunction; onLight: VoidFunction }) {
  const theme = useChangeTheme({ ...props, sync: false })
  return <div data-testid="change-theme">{ theme }</div>
}

describe('页面主题 Hook', () => {
  beforeEach(() => {
    localStorage.removeItem(THEME_KEY)
    delete document.documentElement.dataset.themeOverride
    document.documentElement.className = ''
  })
  afterEach(() => vi.unstubAllGlobals())

  it('未初始化 controller 也能读取并由用户主动切换', async () => {
    setHTMLTheme('dark')
    render(<ThemeProbe />)
    expect(screen.getByRole('button').textContent).toBe('dark')
    await act(async () => fireEvent.click(screen.getByRole('button')))
    expect(screen.getByRole('button').textContent).toBe('light')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
  })

  it('只读模式不修改页面，并跟随外部 class 更新', async () => {
    render(<ThemeProbe />)
    expect(document.documentElement.className).toBe('')
    await act(async () => applyThemeToElement(document.documentElement, 'dark'))
    expect(screen.getByRole('button').textContent).toBe('dark')
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
  })

  it('没有页面主题类时只观察系统变化，不应用或持久化', async () => {
    let dark = false
    let change: (() => void) | undefined
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return dark
      },
      addEventListener: (_event: string, listener: () => void) => {
        change = listener
      },
      removeEventListener: () => {},
    }))
    render(<ThemeProbe />)
    expect(screen.getByRole('button').textContent).toBe('light')
    dark = true
    await act(async () => change?.())
    expect(screen.getByRole('button').textContent).toBe('dark')
    expect(document.documentElement.className).toBe('')
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
  })

  it('sync 模式应用系统主题，并在卸载时清理监听', async () => {
    let dark = true
    let change: (() => void) | undefined
    const remove = vi.fn(() => {
      change = undefined
    })
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return dark
      },
      addEventListener: (_event: string, listener: () => void) => {
        change = listener
      },
      removeEventListener: remove,
    }))
    const view = render(<ThemeProbe sync />)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
    dark = false
    await act(async () => change?.())
    expect(document.documentElement.classList.contains('light')).toBe(true)
    expect(screen.getByRole('button').textContent).toBe('light')
    view.unmount()
    expect(remove).toHaveBeenCalledOnce()
  })

  it('应用主题覆盖时不会被 sync 或用户切换覆盖', async () => {
    document.documentElement.dataset.themeOverride = 'dark'
    applyThemeToElement(document.documentElement, 'dark')
    localStorage.setItem(THEME_KEY, 'light')
    render(<ThemeProbe sync />)
    await act(async () => fireEvent.click(screen.getByRole('button')))
    expect(screen.getByRole('button').textContent).toBe('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
  })

  it('useChangeTheme 在实际颜色变化时触发回调', async () => {
    setHTMLTheme('light')
    const onDark = vi.fn()
    const onLight = vi.fn()
    render(<ChangeThemeProbe onDark={ onDark } onLight={ onLight } />)
    expect(onLight).toHaveBeenCalledTimes(1)
    await act(async () => toggleTheme('dark'))
    expect(screen.getByTestId('change-theme').textContent).toBe('dark')
    expect(onDark).toHaveBeenCalledTimes(1)
    await act(async () => toggleTheme('light'))
    expect(onLight).toHaveBeenCalledTimes(2)
  })
})
