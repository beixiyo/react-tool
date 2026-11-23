import type { Theme } from '@jl-org/tool'

import type { ApplyThemeOptions } from './types'

function getColorSchemeQuery(): MediaQueryList | undefined {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
  return window.matchMedia('(prefers-color-scheme: dark)')
}

/** 读取当前窗口的有效色彩偏好；不支持查询时返回浅色 */
export function getPreferredColorScheme(): Theme {
  return getColorSchemeQuery()?.matches
    ? 'dark'
    : 'light'
}

/** 订阅色彩偏好变化，回调读取当下的值而非排队事件的快照；返回解绑函数 */
export function subscribePreferredColorScheme(listener: (theme: Theme) => void): VoidFunction {
  const query = getColorSchemeQuery()
  if (!query) return () => {}

  const onChange = () =>
    listener(
      query.matches
        ? 'dark'
        : 'light',
    )
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** 获取当前文档的根元素；SSR 或根元素尚未创建时返回 undefined */
export function getDocumentElement(): HTMLElement | undefined {
  if (typeof document !== 'undefined') return document.documentElement ?? undefined
}

/**
 * 应用主题 class，不读写偏好、不注册监听
 * @param element 目标元素，默认 `document.documentElement`
 * @param theme 目标主题，默认 `'light'`
 */
export function applyThemeToElement(
  element = getDocumentElement(),
  theme: Theme = 'light',
  options?: ApplyThemeOptions,
): void {
  if (!element) return

  const isDark = theme === 'dark'
  element.classList.toggle('dark', isDark)
  element.classList.toggle('light', !isDark)

  if (options?.syncColorScheme) element.style.colorScheme = theme
}
