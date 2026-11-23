import type { Theme } from '@jl-org/tool'
import { THEME_KEY } from 'config'
import { applyThemeToElement, getDocumentElement, getPreferredColorScheme, subscribePreferredColorScheme } from 'utils/theme'
import type { ApplyThemeOptions } from 'utils/theme'

const listeners = new Set<VoidFunction>()
let observer: MutationObserver | undefined
let stopSystem: VoidFunction | undefined
let syncUsers = 0

function getOverride(): Theme | undefined {
  const value = getDocumentElement()?.dataset.themeOverride
  return value === 'light' || value === 'dark'
    ? value
    : undefined
}

/** 读取偏好，应用覆盖值优先于本地选择和系统外观 */
export function getCurrentTheme(): { theme: Theme; fromLocal: boolean } {
  const override = getOverride()
  if (override) return { theme: override, fromLocal: false }

  let saved: string | null = null
  try {
    if (typeof localStorage !== 'undefined') saved = localStorage.getItem(THEME_KEY)
  }
  catch {
    // 存储不可用时回退到系统外观
  }
  if (saved === 'light' || saved === 'dark') return { theme: saved, fromLocal: true }
  return { theme: getPreferredColorScheme(), fromLocal: false }
}

/** 只应用实际主题，不改变持久化偏好 */
export function setHTMLTheme(theme: Theme, options?: ApplyThemeOptions) {
  applyThemeToElement(getDocumentElement(), getOverride() ?? theme, options)
}

/** 用户主动切换主题，并保存选择 */
export function toggleTheme(theme?: Theme): Theme {
  const override = getOverride()
  if (override) return override

  const next = theme ?? (getThemeSnapshot() === 'dark'
    ? 'light'
    : 'dark')
  if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_KEY, next)
  setHTMLTheme(next)
  return next
}

/** 获取页面当前的实际颜色；没有主题类时读取系统外观 */
export function getThemeSnapshot(): Theme {
  const root = getDocumentElement()
  if (root?.classList.contains('dark')) return 'dark'
  if (root?.classList.contains('light')) return 'light'
  return getPreferredColorScheme()
}

/** 服务端渲染的默认主题 */
export function getServerThemeSnapshot(): Theme {
  return 'light'
}

function notify() {
  for (const listener of listeners) listener()
}

/** 订阅页面主题；首个订阅启动监听，最后一个订阅负责清理 */
export function subscribeTheme(listener: VoidFunction): VoidFunction {
  listeners.add(listener)
  if (listeners.size === 1) {
    const root = getDocumentElement()
    if (root && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(notify)
      observer.observe(root, { attributes: true, attributeFilter: ['class', 'data-theme-override'] })
    }
    stopSystem = subscribePreferredColorScheme(() => {
      if (syncUsers > 0 && !getOverride() && !getCurrentTheme().fromLocal) setHTMLTheme(getPreferredColorScheme())
      notify()
    })
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      observer?.disconnect()
      observer = undefined
      stopSystem?.()
      stopSystem = undefined
    }
  }
}

/** 同步调用方的页面主题，返回对应的清理函数 */
export function startThemeSync(): VoidFunction {
  syncUsers++
  setHTMLTheme(getCurrentTheme().theme)
  let active = true
  return () => {
    if (!active) return
    active = false
    syncUsers--
  }
}

/** 覆盖当前文档的主题，供应用级外观投影使用 */
export function setThemeOverride(theme: Theme, options?: ApplyThemeOptions) {
  const root = getDocumentElement()
  if (!root) return
  root.dataset.themeOverride = theme
  setHTMLTheme(theme, options)
}
