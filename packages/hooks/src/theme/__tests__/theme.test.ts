import { THEME_KEY } from 'config'
import { beforeEach, describe, expect, it } from 'vitest'
import { getCurrentTheme, setHTMLTheme, toggleTheme } from '../theme'

describe('主题辅助函数', () => {
  beforeEach(() => {
    localStorage.removeItem(THEME_KEY)
    delete document.documentElement.dataset.themeOverride
    document.documentElement.className = ''
  })

  it('仅设置选中的 html 主题类名', () => {
    setHTMLTheme('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    setHTMLTheme('light')
    expect(document.documentElement.classList.contains('light')).toBe(true)
  })

  it('用户切换时持久化主题选择', () => {
    expect(toggleTheme('dark')).toBe('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(getCurrentTheme()).toEqual({ fromLocal: true, theme: 'dark' })
  })

  it('未提供目标主题时基于页面实际主题切换', () => {
    toggleTheme('dark')
    expect(toggleTheme()).toBe('light')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
  })
})
