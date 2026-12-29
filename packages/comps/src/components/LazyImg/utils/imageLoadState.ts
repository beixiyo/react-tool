/** 定义 LazyImg 资源加载状态及其纯状态计算 */

import type { LazyImgResolveReason, LazyImgSource } from '../types'
import { createImageRequestKey, isImageLoaded } from './index'

/** 根据资源输入和加载策略创建当前身份的初始状态 */
export function createInitialImageLoadState(options: CreateInitialImageLoadStateOptions): ImageLoadState {
  const {
    sourceKey,
    source,
    lazy,
    hasResolver,
  } = options
  const inputKey = createImageRequestKey(source.src, source.srcSet, source.sizes)
  const hasInputSource = Boolean(inputKey)

  if (!sourceKey || (!hasResolver && !hasInputSource)) {
    return {
      sourceKey,
      inputKey,
      status: 'error',
      source: undefined,
      resolvedByResolver: hasResolver,
      retryable: false,
      attempt: 0,
      reason: 'initial',
      backoffIndex: 0,
    }
  }

  if (hasResolver) {
    return {
      sourceKey,
      inputKey,
      status: lazy
        ? 'idle'
        : 'loading',
      source: undefined,
      resolvedByResolver: true,
      retryable: true,
      attempt: 0,
      reason: 'initial',
      backoffIndex: 0,
    }
  }

  if (isImageLoaded(sourceKey)) {
    return {
      sourceKey,
      inputKey,
      status: 'loaded',
      source: snapshotImageSource(source),
      resolvedByResolver: false,
      retryable: true,
      attempt: 0,
      reason: 'initial',
      backoffIndex: 0,
    }
  }

  return {
    sourceKey,
    inputKey,
    status: lazy
      ? 'idle'
      : 'loading',
    source: lazy
      ? undefined
      : snapshotImageSource(source),
    resolvedByResolver: false,
    retryable: true,
    attempt: 0,
    reason: 'initial',
    backoffIndex: 0,
  }
}

/** 基于上一状态计算一次重试的下一状态；同一次状态更新内同步切换 attempt、status 与退避计数 */
export function createRetryImageLoadState(options: CreateRetryImageLoadStateOptions): ImageLoadState {
  const {
    previous,
    source,
    inputKey,
    hasResolver,
    reason,
  } = options
  const hasInputSource = Boolean(inputKey)
  const nextBackoffIndex = reason === 'backoff'
    ? previous.backoffIndex + 1
    : reason === 'recovery'
      ? previous.backoffIndex
      : 0

  if (!previous.sourceKey || (!hasResolver && !hasInputSource)) {
    return {
      sourceKey: previous.sourceKey,
      inputKey,
      status: 'error',
      source: undefined,
      resolvedByResolver: hasResolver,
      retryable: false,
      attempt: previous.attempt + 1,
      reason,
      backoffIndex: nextBackoffIndex,
    }
  }

  return {
    sourceKey: previous.sourceKey,
    inputKey,
    status: 'loading',
    source: hasResolver
      ? undefined
      : snapshotImageSource(source),
    resolvedByResolver: hasResolver,
    retryable: true,
    attempt: previous.attempt + 1,
    reason,
    backoffIndex: nextBackoffIndex,
  }
}

/** 判断初始状态是否已经开始请求图片或不再需要启动请求 */
export function hasImageSourceStarted(state: ImageLoadState, hasResolver: boolean) {
  if (state.status === 'error' || state.status === 'loaded') return true
  return !hasResolver && state.status === 'loading'
}

export function snapshotImageSource(source: LazyImgSource): LazyImgSource {
  return {
    src: source.src,
    srcSet: source.srcSet,
    sizes: source.sizes,
  }
}

/** LazyImg 从等待视口到浏览器完成请求的状态 */
export type ImageLoadStatus = 'idle' | 'loading' | 'loaded' | 'error'

/** 单个资源身份对应的完整加载与重试状态（单一真源） */
export type ImageLoadState = {
  sourceKey: string
  /** 本次加载对应的完整原始地址标识，用于错误态下感知新签名 URL */
  inputKey: string
  status: ImageLoadStatus
  source?: LazyImgSource
  resolvedByResolver: boolean
  retryable: boolean
  attempt: number
  reason: LazyImgResolveReason
  backoffIndex: number
}

/** 生命周期提交解析结果时仅更新状态、地址与可重试标志，保留当前重试元信息 */
export type LifecycleLoadPatch = Pick<
  ImageLoadState,
  'status' | 'source' | 'resolvedByResolver' | 'retryable'
>

type CreateInitialImageLoadStateOptions = {
  sourceKey: string
  source: LazyImgSource
  lazy: boolean
  hasResolver: boolean
}

type CreateRetryImageLoadStateOptions = {
  previous: ImageLoadState
  source: LazyImgSource
  inputKey: string
  hasResolver: boolean
  reason: LazyImgResolveReason
}
