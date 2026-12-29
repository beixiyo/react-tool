/** 管理 LazyImg 的稳定资源身份、异步解析与生命周期 */

import { useLatestCallback, useLatestRef } from 'hooks'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type {
  LazyImgResolveContext,
  LazyImgResolvedSource,
  LazyImgResolveReason,
  LazyImgSource,
  LazyImgSourceErrorContext,
} from '../types'
import { createImageRequestKey, isImageLoaded } from '../utils'
import {
  createInitialImageLoadState,
  createRetryImageLoadState,
  hasImageSourceStarted,
  snapshotImageSource,
} from '../utils/imageLoadState'
import type { ImageLoadState, LifecycleLoadPatch } from '../utils/imageLoadState'
import {
  disposeImageSource,
  isImageSourceLifecycleCurrent,
  releaseImageSourceLifecycle,
  runImageSourceErrorRecovery,
  startImageSourceResolution,
} from '../utils/imageSourceLifecycle'
import type { ImageSourceLifecycle } from '../utils/imageSourceLifecycle'
import { useImageRetry } from './useImageRetry'

const useIsomorphicLayoutEffect = typeof window === 'undefined'
  ? useEffect
  : useLayoutEffect

/** 以 `sourceKey` 为边界持有和解析当前图片资源，支持重试与 `<Activity>` 重激活恢复 */
export function useImageSource(options: UseImageSourceOptions) {
  const {
    source,
    sourceKey: customSourceKey,
    lazy,
    resolveSource,
    onResolveError,
    onDisposeError,
    onSourceError,
    retryDelays,
    retryOnReconnect = false,
  } = options

  const sourceRef = useLatestRef(source)
  const resolveSourceRef = useLatestRef(resolveSource)

  const inputKey = createImageRequestKey(source.src, source.srcSet, source.sizes)
  const sourceKey = customSourceKey ?? inputKey
  const hasResolver = Boolean(resolveSource)

  const initialState = createInitialImageLoadState({
    sourceKey,
    source,
    lazy,
    hasResolver,
  })
  const [state, setState] = useState<ImageLoadState>(initialState)
  const activeLifecycleRef = useRef<ImageSourceLifecycle | undefined>(undefined)

  /** 换源首帧直接使用新身份初态；同 sourceKey 错误态下收到新地址（如新签名 URL）直接切回重试态 */
  let currentState = state.sourceKey === sourceKey
    ? state
    : initialState
  if (
    currentState.status === 'error'
    && inputKey
    && currentState.inputKey !== inputKey
  ) {
    currentState = createRetryImageLoadState({
      previous: currentState,
      source,
      inputKey,
      hasResolver,
      reason: 'source-updated',
    })
    setState(currentState)
  }

  const reportResolveError = useLatestCallback((error: unknown) => {
    onResolveError?.(error)
  })

  const reportDisposeError = useLatestCallback((error: unknown) => {
    onDisposeError?.(error)
  })

  const commitLifecyclePatch = useLatestCallback((
    lifecycle: ImageSourceLifecycle,
    patch: LifecycleLoadPatch,
  ) => {
    if (!isImageSourceLifecycleCurrent(lifecycle, activeLifecycleRef.current)) return false

    setState((current) =>
      current.sourceKey === lifecycle.sourceKey && current.attempt === lifecycle.attempt
        ? { ...current, ...patch }
        : current
    )
    return true
  })

  const triggerRetry = useLatestCallback((reason: LazyImgResolveReason) => {
    setState((current) => {
      const latestSource = sourceRef.current
      const latestInputKey = createImageRequestKey(
        latestSource.src,
        latestSource.srcSet,
        latestSource.sizes,
      )
      const latestHasResolver = Boolean(resolveSourceRef.current)
      const base = current.sourceKey === sourceKey
        ? current
        : createInitialImageLoadState({
            sourceKey,
            source: latestSource,
            lazy: false,
            hasResolver: latestHasResolver,
          })

      return createRetryImageLoadState({
        previous: base,
        source: latestSource,
        inputKey: latestInputKey,
        hasResolver: latestHasResolver,
        reason,
      })
    })
  })

  useImageRetry({
    sourceKey,
    active: currentState.status === 'error',
    retryable: currentState.retryable,
    attempt: currentState.attempt,
    backoffIndex: currentState.backoffIndex,
    retryDelays,
    retryOnReconnect,
    onRetry: triggerRetry,
  })

  const installResolvedSource = useLatestCallback((
    lifecycle: ImageSourceLifecycle,
    resolvedSource: LazyImgResolvedSource,
  ) => {
    if (!isImageSourceLifecycleCurrent(lifecycle, activeLifecycleRef.current)) {
      disposeImageSource(resolvedSource.dispose, reportDisposeError)
      return
    }

    if (!createImageRequestKey(resolvedSource.src, resolvedSource.srcSet, resolvedSource.sizes)) {
      disposeImageSource(resolvedSource.dispose, reportDisposeError)
      commitLifecyclePatch(lifecycle, {
        status: 'error',
        source: undefined,
        resolvedByResolver: true,
        retryable: false,
      })
      reportResolveError(new Error('LazyImg resolveSource returned an empty image source'))
      return
    }

    lifecycle.dispose = resolvedSource.dispose
    commitLifecyclePatch(lifecycle, {
      status: resolvedSource.reuseLoadedState && isImageLoaded(lifecycle.sourceKey)
        ? 'loaded'
        : 'loading',
      source: snapshotImageSource(resolvedSource),
      resolvedByResolver: true,
      retryable: resolvedSource.retryable ?? true,
    })
  })

  const rejectResolvedSource = useLatestCallback((
    lifecycle: ImageSourceLifecycle,
    error: unknown,
  ) => {
    const committed = commitLifecyclePatch(lifecycle, {
      status: 'error',
      source: undefined,
      resolvedByResolver: true,
      retryable: true,
    })
    if (committed) reportResolveError(error)
  })

  const startLoading = useLatestCallback(() => {
    const lifecycle = activeLifecycleRef.current
    if (!lifecycle || lifecycle.started) return

    lifecycle.started = true
    const resolver = resolveSourceRef.current
    const currentSource = snapshotImageSource(sourceRef.current)

    if (!resolver) {
      const hasSource = Boolean(createImageRequestKey(
        currentSource.src,
        currentSource.srcSet,
        currentSource.sizes,
      ))
      commitLifecyclePatch(lifecycle, {
        status: hasSource
          ? 'loading'
          : 'error',
        source: hasSource
          ? currentSource
          : undefined,
        resolvedByResolver: false,
        retryable: hasSource,
      })
      return
    }

    const committed = commitLifecyclePatch(lifecycle, {
      status: 'loading',
      source: undefined,
      resolvedByResolver: true,
      retryable: true,
    })
    if (!committed) return

    startImageSourceResolution({
      lifecycle,
      source: currentSource,
      resolveSource: resolver,
      onResolved: (resolvedSource) => installResolvedSource(lifecycle, resolvedSource),
      onRejected: (error) => rejectResolvedSource(lifecycle, error),
    })
  })

  /** 按 `(sourceKey, attempt)` 建立可取消、可释放的生命周期；`<Activity>` 隐藏再显示时重新持有外部句柄 */
  useIsomorphicLayoutEffect(() => {
    const latestHasResolver = Boolean(resolveSourceRef.current)
    const isRetry = currentState.attempt > 0
    const nextState: ImageLoadState = isRetry
      ? {
          ...currentState,
          status: latestHasResolver || Boolean(currentState.inputKey)
            ? 'loading'
            : 'error',
          source: latestHasResolver
            ? undefined
            : currentState.inputKey
              ? snapshotImageSource(sourceRef.current)
              : undefined,
          resolvedByResolver: latestHasResolver,
        }
      : createInitialImageLoadState({
          sourceKey,
          source: sourceRef.current,
          lazy,
          hasResolver: latestHasResolver,
        })

    const lifecycle: ImageSourceLifecycle = {
      sourceKey,
      attempt: nextState.attempt,
      reason: nextState.reason,
      active: true,
      started: hasImageSourceStarted(nextState, latestHasResolver),
    }
    activeLifecycleRef.current = lifecycle

    setState((current) => {
      /**
       * 无 resolveSource 时不存在被 cleanup 释放的外部句柄；同身份同 attempt 在 `<Activity>` 重激活时
       * 保留已加载态，避免 DOM 未重建、浏览器不再触发 onLoad 而卡在骨架屏
       */
      if (!latestHasResolver && current.sourceKey === sourceKey && current.attempt === nextState.attempt) {
        return current
      }

      if (isSameLoadState(current, nextState)) return current
      return nextState
    })

    return () => {
      releaseImageSourceLifecycle(lifecycle, reportDisposeError)
      if (activeLifecycleRef.current === lifecycle) activeLifecycleRef.current = undefined
    }
  }, [sourceKey, currentState.attempt])

  const markLoaded = useLatestCallback(() => {
    setState((current) =>
      current.sourceKey === sourceKey
        ? { ...current, status: 'loaded' }
        : current
    )
  })

  const markError = useLatestCallback(() => {
    setState((current) =>
      current.sourceKey === sourceKey
        ? { ...current, status: 'error' }
        : current
    )
  })

  const handleSourceError = useLatestCallback((onUnhandledError: () => void) => {
    const lifecycle = activeLifecycleRef.current
    if (!lifecycle || !isImageSourceLifecycleCurrent(lifecycle, activeLifecycleRef.current)) return

    runImageSourceErrorRecovery({
      lifecycle,
      getCurrentLifecycle: () => activeLifecycleRef.current,
      context: {
        ...snapshotImageSource(source),
        sourceKey: lifecycle.sourceKey,
        resolvedSrc: currentState.source?.src,
        attempt: lifecycle.attempt,
        reason: lifecycle.reason,
      },
      onSourceError,
      onRecover: () => triggerRetry('recovery'),
      onGiveUp: () => {
        markError()
        onUnhandledError()
      },
    })
  })

  const retry = useLatestCallback(() => {
    triggerRetry('manual')
  })

  return {
    sourceKey,
    attempt: currentState.attempt,
    status: currentState.status,
    resolvedSource: currentState.source,
    resolvedByResolver: currentState.resolvedByResolver,
    shouldStartLoading: currentState.status === 'idle'
      || (
        currentState.status === 'loading'
        && currentState.resolvedByResolver
        && !currentState.source
      ),
    shouldRequest: Boolean(currentState.source)
      && (currentState.status === 'loading' || currentState.status === 'loaded'),
    startLoading,
    markLoaded,
    markError,
    handleSourceError,
    retry,
  }
}

function isSameLoadState(a: ImageLoadState, b: ImageLoadState): boolean {
  return a.sourceKey === b.sourceKey
    && a.inputKey === b.inputKey
    && a.status === b.status
    && a.source?.src === b.source?.src
    && a.source?.srcSet === b.source?.srcSet
    && a.source?.sizes === b.source?.sizes
    && a.resolvedByResolver === b.resolvedByResolver
    && a.retryable === b.retryable
    && a.attempt === b.attempt
    && a.reason === b.reason
    && a.backoffIndex === b.backoffIndex
}

type UseImageSourceOptions = {
  source: LazyImgSource
  sourceKey?: string
  lazy: boolean
  resolveSource?: (
    context: LazyImgResolveContext,
  ) => LazyImgResolvedSource | Promise<LazyImgResolvedSource>
  onResolveError?: (error: unknown) => void
  onDisposeError?: (error: unknown) => void
  onSourceError?: (
    context: LazyImgSourceErrorContext,
  ) => boolean | void | Promise<boolean | void>
  retryDelays?: readonly number[]
  retryOnReconnect?: boolean
}
