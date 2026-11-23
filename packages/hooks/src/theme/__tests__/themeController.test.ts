import { createThemeController, createWebThemeAdapter } from 'utils/theme'
import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.themeOverride
  document.documentElement.removeAttribute('class')
  vi.unstubAllGlobals()
})

it('浏览器偏好立即应用系统颜色，并在系统改变时更新', async () => {
  let dark = true
  let listener: (() => void) | undefined
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return dark
    },
    addEventListener: (_event: string, callback: () => void) => {
      listener = callback
    },
    removeEventListener: () => {
      listener = undefined
    },
  }))
  const controller = createThemeController({ adapter: createWebThemeAdapter({ key: 'test-theme' }) })
  await controller.initialize()
  expect(controller.getSnapshot()).toEqual({ preference: 'system', theme: 'dark', ready: true })
  dark = false
  listener?.()
  expect(controller.getSnapshot().theme).toBe('light')
  await controller.setPreference('dark')
  expect(localStorage.getItem('test-theme')).toBe('dark')
  listener?.()
  expect(controller.getSnapshot().theme).toBe('dark')
  controller.dispose()
  expect(listener).toBeUndefined()
})

it('旧的异步初始化结果不会覆盖已提交的新偏好', async () => {
  let resolveRead!: (value: 'light') => void
  const controller = createThemeController({
    adapter: {
      read: () =>
        new Promise((resolve) => {
          resolveRead = resolve
        }),
      write: () => {},
    },
  })
  const initializing = controller.initialize()
  await controller.setPreference('dark')
  resolveRead('light')
  await initializing
  expect(controller.getSnapshot().preference).toBe('dark')
  controller.dispose()
})

it('实际颜色相同时仍同步偏好，并在销毁后停止订阅', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  let notify: ((preference: 'system' | 'light' | 'dark') => void) | undefined
  const controller = createThemeController({
    adapter: {
      read: () => 'dark',
      write: () => {},
      subscribe: (listener) => {
        notify = listener
        return () => {
          notify = undefined
        }
      },
    },
  })
  await controller.initialize()
  const listener = vi.fn()
  controller.subscribe(listener)
  notify?.('system')
  expect(controller.getSnapshot()).toEqual({ preference: 'system', theme: 'dark', ready: true })
  expect(listener).toHaveBeenCalledOnce()
  controller.dispose()
  expect(notify).toBeUndefined()
})
