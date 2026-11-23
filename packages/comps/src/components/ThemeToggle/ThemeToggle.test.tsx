import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { THEME_KEY } from 'config'
import { afterEach, expect, it } from 'vitest'
import { ThemeToggle } from './ThemeToggle'

afterEach(() => {
  localStorage.removeItem(THEME_KEY)
  document.documentElement.removeAttribute('class')
  delete document.documentElement.dataset.themeOverride
})

it('无需主题 Provider 或初始化即可由用户主动切换主题', async () => {
  document.documentElement.className = 'light'
  render(<ThemeToggle />)
  fireEvent.click(screen.getByLabelText('Switch to dark mode'))
  await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(true))
  expect(localStorage.getItem(THEME_KEY)).toBe('dark')
})
