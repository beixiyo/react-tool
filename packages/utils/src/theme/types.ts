import type { Theme } from '@jl-org/tool'
import type { createThemeController } from './controller'

/** DOM 主题外观选项 */
export type ApplyThemeOptions = {
  /**
   * 同时设置 CSS `color-scheme`，让原生表单控件和滚动条跟随主题
   * @default false
   */
  syncColorScheme?: boolean
}

/** 用户选择的主题；system 持续跟随系统外观 */
export type ThemePreference = Theme | 'system'

/** 持久化及外部偏好更新的适配器 */
export type ThemePreferenceAdapter = {
  read: () => ThemePreference | Promise<ThemePreference>
  write: (preference: ThemePreference) => void | Promise<void>
  subscribe?: (listener: (preference: ThemePreference) => void) => VoidFunction
}

/** 当前偏好和实际颜色；初始化完成前偏好未确定 */
export type ThemeSnapshot = {
  preference: ThemePreference | undefined
  theme: Theme
  ready: boolean
}

/** 控制器公开接口 */
export type ThemeController = ReturnType<typeof createThemeController>
