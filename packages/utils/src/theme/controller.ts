import type { Theme } from '@jl-org/tool'
import { THEME_KEY } from 'config'
import { applyThemeToElement, getDocumentElement, getPreferredColorScheme, subscribePreferredColorScheme } from './dom'
import type { ThemePreference, ThemePreferenceAdapter, ThemeSnapshot } from './types'

/** 创建浏览器主题偏好适配器 */
export function createWebThemeAdapter(options?: { key?: string }): ThemePreferenceAdapter {
  const key = options?.key ?? THEME_KEY
  return {
    read() {
      if (typeof localStorage === 'undefined') return 'system'
      const value = localStorage.getItem(key)
      return value === 'light' || value === 'dark'
        ? value
        : 'system'
    },
    write(preference) {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(key, preference)
    },
    subscribe(listener) {
      if (typeof window === 'undefined') return () => {}
      const onStorage = (event: StorageEvent) => {
        if (event.key !== key) return
        listener(
          event.newValue === 'light' || event.newValue === 'dark'
            ? event.newValue
            : 'system',
        )
      }
      window.addEventListener('storage', onStorage)
      return () => window.removeEventListener('storage', onStorage)
    },
  }
}

/** 创建无副作用的主题控制器；调用 initialize 后开始监听 */
export function createThemeController(options?: { adapter?: ThemePreferenceAdapter }) {
  const adapter = options?.adapter ?? createWebThemeAdapter()
  const root = getDocumentElement()
  const initial: Theme = root?.classList.contains('dark')
    ? 'dark'
    : root?.classList.contains('light')
    ? 'light'
    : getPreferredColorScheme()

  let snapshot: ThemeSnapshot = { preference: undefined, theme: initial, ready: false }
  let version = 0
  let active = false
  let stopSystem: VoidFunction | undefined
  let stopAdapter: VoidFunction | undefined
  let observer: MutationObserver | undefined
  let writeQueue = Promise.resolve()
  const listeners = new Set<VoidFunction>()

  function publish(preference: ThemePreference) {
    const theme = preference === 'system'
      ? getPreferredColorScheme()
      : preference

    const changed = snapshot.preference !== preference || snapshot.theme !== theme
    if (changed) snapshot = { preference, theme, ready: true }

    const element = getDocumentElement()
    if (element) {
      applyThemeToElement(element, theme, { syncColorScheme: true })
    }

    if (changed) { for (const listener of listeners) listener() }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: VoidFunction) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async initialize() {
      if (active) return
      active = true
      const start = version

      try {
        stopAdapter = adapter.subscribe?.((preference) => {
          version++
          if (active) publish(preference)
        })
        stopSystem = subscribePreferredColorScheme(() => {
          if (active && snapshot.preference === 'system') publish('system')
        })

        const element = getDocumentElement()
        if (element && typeof MutationObserver !== 'undefined') {
          observer = new MutationObserver(() => {
            const theme = element.classList.contains('dark')
              ? 'dark'
              : 'light'
            if (snapshot.theme === theme) return
            snapshot = { ...snapshot, theme }
            for (const listener of listeners) listener()
          })

          observer.observe(element, { attributes: true, attributeFilter: ['class'] })
        }
        const preference = await adapter.read()
        if (active && start === version) publish(preference)
      }
      catch (error) {
        if (active && start === version) {
          stopAdapter?.()
          stopSystem?.()
          observer?.disconnect()
          active = false
        }
        throw error
      }
    },
    async setPreference(preference: ThemePreference) {
      if (!active) throw new Error('Theme controller is not initialized')
      const current = ++version
      const operation = writeQueue.then(() => adapter.write(preference))
      writeQueue = operation.catch(() => {})
      await operation
      if (active && current === version) publish(preference)
    },
    async toggleTheme() {
      const next = snapshot.theme === 'dark'
        ? 'light'
        : 'dark'
      await this.setPreference(next)
      return next
    },
    dispose() {
      if (!active) return
      active = false
      version++
      stopSystem?.()
      stopAdapter?.()
      observer?.disconnect()
      observer = undefined
      stopSystem = undefined
      stopAdapter = undefined
    },
  }
}

/** 不自动初始化的默认浏览器主题控制器 */
export const defaultThemeController = createThemeController()
