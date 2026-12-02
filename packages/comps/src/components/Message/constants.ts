import { AlertCircle, AlertTriangle, CheckCircle, Info, Loader2 } from 'lucide-react'

export const DURATION = 3000

/**
 * 堆叠布局相关常量（需与 MessageContainer 的 className 保持一致）
 *
 * - `STACK_TOP_OFFSET`：容器距顶部距离，对应 `top-16`
 * - `STACK_GAP`：相邻消息间距，对应 `gap-3`
 * - `STACK_BOTTOM_MARGIN`：堆叠到底部时预留的安全边距
 */
export const STACK_TOP_OFFSET = 64
export const STACK_GAP = 12
export const STACK_BOTTOM_MARGIN = 16

const SOLID_BORDER = 'dark:border dark:border-border'

/**
 * 各变体外观（底色、文字色、深色边框统一挂在根节点 `bg`，内层文字与图标继承 `currentColor`，
 * 便于外部仅通过 `className` 一次性覆盖底色、前景色与边框）
 */
export const variantStyles = {
  default: {
    bg: `bg-background text-text2 ${SOLID_BORDER}`,
    icon: Info,
    iconBg: 'bg-background2',
  },
  success: {
    bg: `bg-background text-success ${SOLID_BORDER}`,
    icon: CheckCircle,
    iconBg: 'bg-successBg',
  },
  warning: {
    bg: `bg-background text-warning ${SOLID_BORDER}`,
    icon: AlertTriangle,
    iconBg: 'bg-warningBg',
  },
  danger: {
    bg: `bg-background text-danger ${SOLID_BORDER}`,
    icon: AlertCircle,
    iconBg: 'bg-dangerBg',
  },
  error: {
    bg: `bg-background text-danger ${SOLID_BORDER}`,
    icon: AlertCircle,
    iconBg: 'bg-dangerBg',
  },
  info: {
    bg: `bg-background text-info ${SOLID_BORDER}`,
    icon: Info,
    iconBg: 'bg-infoBg',
  },
  loading: {
    bg: 'bg-black/70 text-white',
    icon: Loader2,
    iconBg: '',
  },
  neutral: {
    bg: 'bg-black/70 text-white',
    icon: Loader2,
    iconBg: '',
  },
} as const
