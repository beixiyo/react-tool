import type { Theme } from '@jl-org/tool'
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { useLatestRef } from '../ref'
import { getServerThemeSnapshot, getThemeSnapshot, startThemeSync, subscribeTheme, toggleTheme } from './theme'

/**
 * 监听主题变化，触发对应回调，并返回当前主题的响应式快照
 *
 * - 首次挂载会立即触发一次当前主题对应的回调
 * - `sync` 为 true 时将主题同步到页面；false 时只观察
 * - html class 被外部脚本修改时同步到返回值
 * - 回调只在主题真正变化时触发（页面没切，回调不响）
 *
 * @returns 当前主题 `'light' | 'dark'`
 *
 * @example
 * useChangeTheme({
 *   onDark: () => console.log('切换到深色'),
 *   onLight: () => console.log('切换到浅色'),
 * })
 */
export function useChangeTheme(options?: UseChangeThemeOptions): Theme {
  const { onLight, onDark, sync = true } = options || {}
  const handleLight = useLatestRef(onLight)
  const handleDark = useLatestRef(onDark)

  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot)

  useEffect(() => {
    if (sync) return startThemeSync()
  }, [sync])

  /** 主题变化（含首次挂载）触发对应回调 */
  useEffect(
    () => {
      theme === 'dark'
        ? handleDark.current?.()
        : handleLight.current?.()
    },
    [theme],
  )

  return theme
}

/**
 * 获取和设置当前主题
 *
 * - 默认只观察页面主题，不主动修改页面或写入偏好
 * - `sync: true` 时应用当前偏好，并在未指定本地偏好时跟随系统变化
 * - `setTheme(theme)` 应用并保存指定颜色；不传参数时切换当前颜色
 * - 应用级主题覆盖生效时，`setTheme` 保持覆盖值，不写入本地偏好
 *
 * @param options 配置选项
 * @returns 当前主题及设置函数，设置函数返回实际生效的主题
 *
 * @example
 * // 只观察主题；用户操作时仍可主动切换
 * const [theme, setTheme] = useTheme()
 * setTheme('dark')
 *
 * @example
 * // 主动将偏好同步到页面，并在没有本地选择时跟随系统
 * const [theme, setTheme] = useTheme({ sync: true })
 */
export function useTheme(options?: UseThemeOptions) {
  const { sync = false } = options || {}
  const theme = useChangeTheme({ sync })
  const setTheme = useCallback((newTheme?: Theme) => toggleTheme(newTheme), [])

  return [theme, setTheme] as const
}

/**
 * 丝滑地动画切换主题
 * @example
 * const [theme, setTheme] = useTheme()
 * useInsertStyle({
 *   lightStyleStrOrUrl: new URL('styles/transition/theme.css', import.meta.url).href,
 *   darkStyleStrOrUrl: new URL('styles/transition/theme.css', import.meta.url).href,
 * })
 * const handleToggle = useToggleThemeWithTransition(theme, setTheme)
 *
 * <Button onClick={ handleToggle }>Toggle</Button>
 */
export function useToggleThemeWithTransition(
  theme: Theme,
  setTheme: () => unknown,
) {
  return useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      const x = event.clientX
      const y = event.clientY
      const isDark = theme === 'dark'
      const endRadius = Math.hypot(
        Math.max(x, innerWidth - x),
        Math.max(y, innerHeight - y),
      )

      /** 兼容性处理 */
      if (!document.startViewTransition) {
        void setTheme()
        return
      }
      const transition = document.startViewTransition(async () => {
        await setTheme()
      })

      transition.ready.then(() => {
        const clipPath = [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${endRadius}px at ${x}px ${y}px)`,
        ]

        document.documentElement.animate(
          {
            clipPath: isDark
              ? clipPath
              : [...clipPath].reverse(),
          },
          {
            duration: 400,
            easing: 'ease-in',
            pseudoElement: isDark
              ? '::view-transition-new(root)'
              : '::view-transition-old(root)',
          },
        )
      })
    },
    [setTheme, theme],
  )
}

interface UseChangeThemeOptions {
  /** 主题切换到浅色时触发（含首次挂载） */
  onLight?: VoidFunction
  /** 主题切换到深色时触发（含首次挂载） */
  onDark?: VoidFunction
  /**
   * 是否主动同步主题到页面
   * @default true
   */
  sync?: boolean
}

interface UseThemeOptions {
  /**
   * 是否主动同步主题到页面
   * @default false
   */
  sync?: boolean
}
