import type { Size } from '../../types'

export const defaultConfig = {
  overlapMargin: -10,
  activeGap: 6,
  borderRadius: 12,
  iconSize: 'size-4',
  springStiffness: 280,
  springDamping: 26,
  springMass: 0.9,
  colorTransitionDuration: 0.35,
}

export const sizeConfigs: Record<Exclude<Size, number>, { size: number } & Partial<typeof defaultConfig>> = {
  sm: {
    size: 32,
    overlapMargin: -8,
    activeGap: 3,
    borderRadius: 8,
    iconSize: 'size-3.5',
  },
  md: {
    size: 40,
    overlapMargin: -10,
    activeGap: 4,
    borderRadius: 12,
    iconSize: 'size-4',
  },
  lg: {
    size: 48,
    overlapMargin: -12,
    activeGap: 5,
    borderRadius: 14,
    iconSize: 'size-5',
  },
}

export const ACTIVE_Z_INDEX = 49

/**
 * 判定同项双击的时间窗口（毫秒），取 macOS 默认双击间隔上限。
 * 选中切换伴随 layout 位移动画，原生 DOM dblclick 容易丢失，改用两次 click 窗口判定
 */
export const DOUBLE_CLICK_INTERVAL_MS = 300
