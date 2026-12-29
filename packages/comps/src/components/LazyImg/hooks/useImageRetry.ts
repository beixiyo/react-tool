/** 管理图片错误态下的外部自动重试触发器（退避定时器与联网监听） */

import { useLatestCallback } from 'hooks'
import { useEffect } from 'react'
import type { LazyImgResolveReason } from '../types'

/** 在图片处于错误态时订阅外部重试时机；只通知触发原因，不持有加载状态 */
export function useImageRetry(options: UseImageRetryOptions) {
  const {
    sourceKey,
    active,
    retryable,
    attempt,
    backoffIndex,
    retryDelays,
    retryOnReconnect,
    onRetry,
  } = options
  const handleRetry = useLatestCallback(onRetry)
  const retryDelaysKey = retryDelays?.join(',') ?? ''

  /** 在线状态下按退避序列安排下一次自动重试；离线、不可退避或延迟非法时不排定时器 */
  useEffect(() => {
    if (!active || !retryable || !retryDelays?.length) return
    if (backoffIndex >= retryDelays.length) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return

    const delay = retryDelays[backoffIndex]
    if (!Number.isFinite(delay) || delay < 0) return

    const timer = setTimeout(() => {
      handleRetry('backoff')
    }, delay)

    return () => clearTimeout(timer)
  }, [sourceKey, active, retryable, attempt, backoffIndex, retryDelaysKey])

  /** 断网恢复时自动触发重试 */
  useEffect(() => {
    if (!active || !retryOnReconnect || typeof window === 'undefined') return

    const handleOnline = () => handleRetry('reconnect')
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [sourceKey, active, retryOnReconnect])
}

type UseImageRetryOptions = {
  sourceKey: string
  active: boolean
  retryable: boolean
  attempt: number
  backoffIndex: number
  retryDelays?: readonly number[]
  retryOnReconnect: boolean
  onRetry: (reason: Extract<LazyImgResolveReason, 'backoff' | 'reconnect'>) => void
}
