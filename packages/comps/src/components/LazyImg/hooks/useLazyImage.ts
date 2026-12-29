/** 组合 LazyImg 的视口预加载与浏览器图片事件 */

import { useComposedRef, useLatestCallback } from 'hooks'
import type React from 'react'
import { useEffect, useLayoutEffect } from 'react'
import type {
  LazyImgResolveContext,
  LazyImgResolvedSource,
  LazyImgSource,
  LazyImgSourceErrorContext,
} from '../types'
import { markImageAsLoaded } from '../utils'
import { observeImageVisibility } from '../utils/imageVisibilityObserver'
import { useImageSource } from './useImageSource'

const useIsomorphicLayoutEffect = typeof window === 'undefined'
  ? useEffect
  : useLayoutEffect

/** 管理图片元素从进入预加载范围到浏览器加载完成的交互 */
export function useLazyImage(options: UseLazyImageOptions) {
  const {
    source,
    sourceKey: customSourceKey,
    lazy,
    resolveSource,
    onResolveError,
    onDisposeError,
    onSourceError,
    retryDelays,
    retryOnReconnect,
    onLoad,
    onError,
    ref,
  } = options
  const { elementRef: imgRef, setRef: setImgRef } = useComposedRef<HTMLImageElement>({ ref })
  const {
    sourceKey,
    attempt,
    status,
    resolvedSource,
    resolvedByResolver,
    shouldStartLoading,
    shouldRequest,
    startLoading,
    markLoaded,
    handleSourceError,
    retry,
  } = useImageSource({
    source,
    sourceKey: customSourceKey,
    lazy,
    resolveSource,
    onResolveError,
    onDisposeError,
    onSourceError,
    retryDelays,
    retryOnReconnect,
  })

  useIsomorphicLayoutEffect(() => {
    if ((lazy && attempt === 0) || !shouldStartLoading) return

    startLoading()
  }, [sourceKey, lazy, attempt, shouldStartLoading])

  useEffect(() => {
    if (!lazy || attempt > 0 || !shouldStartLoading) return

    const imageElement = imgRef.current
    if (!imageElement) return

    return observeImageVisibility(imageElement, startLoading)
  }, [sourceKey, lazy, attempt, shouldStartLoading])

  const handleLoad = useLatestCallback((event: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (event.currentTarget !== imgRef.current) return

    markImageAsLoaded(
      sourceKey,
      resolvedByResolver
        ? undefined
        : event.currentTarget.currentSrc || event.currentTarget.src,
    )
    markLoaded()
    onLoad?.(event)
  })

  const handleError = useLatestCallback((event: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (event.currentTarget !== imgRef.current) return

    handleSourceError(() => {
      onError?.(event)
    })
  })

  return {
    imgRef,
    setImgRef,
    sourceKey,
    attempt,
    status,
    resolvedSource,
    shouldRequest,
    handleLoad,
    handleError,
    retry,
  }
}

type UseLazyImageOptions = {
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
  onLoad?: React.ReactEventHandler<HTMLImageElement>
  onError?: React.ReactEventHandler<HTMLImageElement>
  ref?: React.Ref<HTMLImageElement>
}
