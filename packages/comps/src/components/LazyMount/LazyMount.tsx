'use client'

import { memo, Suspense, useRef } from 'react'
import type { LazyMountProps } from './types'

/**
 * 延迟挂载门控：首次满足 `when` 时激活并包裹 `Suspense`，激活后常驻保留子树状态与退出动画
 */
export const LazyMount = memo<LazyMountProps>(({
  when = true,
  fallback = null,
  children,
}) => {
  const activatedRef = useRef(false)
  if (when) {
    activatedRef.current = true
  }

  if (!activatedRef.current) return null

  return <Suspense fallback={ fallback }>{ children }</Suspense>
})

LazyMount.displayName = 'LazyMount'
