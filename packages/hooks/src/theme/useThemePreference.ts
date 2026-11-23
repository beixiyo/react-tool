import { useCallback, useSyncExternalStore } from 'react'
import type { ThemeController, ThemePreference, ThemeSnapshot } from 'utils/theme'

const serverSnapshot: ThemeSnapshot = { preference: undefined, theme: 'light', ready: false }

/** 订阅显式传入的控制器；其初始化与清理由调用方负责 */
export function useThemePreference(controller: ThemeController) {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, () => serverSnapshot)
  const setPreference = useCallback((preference: ThemePreference) => controller.setPreference(preference), [controller])

  return { ...snapshot, setPreference }
}
