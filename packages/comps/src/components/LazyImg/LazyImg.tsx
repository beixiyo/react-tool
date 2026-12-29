/** 渲染 LazyImg 的加载、错误、成功图片与按需预览界面 */
'use client'

import { useLatestCallback } from 'hooks'
import { ImageOff } from 'lucide-react'
import { motion } from 'motion/react'
import { memo, useState } from 'react'
import { cn } from 'utils'
import { Loading } from '../Loading/Loading'
import { PreviewImg } from '../PreviewImg'
import type { PreviewImgProps } from '../PreviewImg/types'
import { useLazyImage } from './hooks/useLazyImage'
import type { LazyImgProps } from './types'

function extractRadiusClass(className?: string) {
  if (!className) return undefined

  const radiusClasses = className
    .split(' ')
    .map((cls) => cls.trim())
    .filter(Boolean)
    .filter((cls) => cls.startsWith('rounded'))

  return radiusClasses.length > 0
    ? radiusClasses.join(' ')
    : undefined
}

/** 支持稳定资源身份、可取消异步解析和自定义预览的懒加载图片 */
export const LazyImg = memo<LazyImgProps>((
  {
    style,
    imgStyle,
    className,
    imgClassName,
    children,

    lazy = true,
    src,
    srcSet,
    sizes,
    sourceKey: customSourceKey,
    resolveSource,
    onResolveError,
    onDisposeError,
    onSourceError,
    retryDelays,
    retryOnReconnect = false,
    retryOnClick = false,
    decoding = 'async',
    loading,
    errorSrc,

    errorText = '',
    loadingText = '',
    keepAspect = true,
    previewable = true,
    showThumbnails = true,
    previewMaskClosable = true,
    previewToolbar,
    previewImages,
    renderPreview,
    onClick,
    onLoad: userOnLoad,
    onError: userOnError,
    layout,
    layoutId,
    ref: externalImgRef,

    ...imgProps
  },
) => {
  const [previewSourceKey, setPreviewSourceKey] = useState<string>()
  const mergedRadiusClass = extractRadiusClass(className || imgClassName)
  const {
    sourceKey,
    attempt,
    status,
    resolvedSource,
    shouldRequest,
    handleLoad,
    handleError,
    setImgRef,
    retry,
  } = useLazyImage({
    source: { src, srcSet, sizes },
    sourceKey: customSourceKey,
    lazy,
    resolveSource,
    onResolveError,
    onDisposeError,
    onSourceError,
    retryDelays,
    retryOnReconnect,
    onLoad: userOnLoad,
    onError: userOnError,
    ref: externalImgRef,
  })
  const [failedErrorImageKey, setFailedErrorImageKey] = useState('')
  const errorImageKey = `${sourceKey}\0${errorSrc || ''}`
  const isLoaded = status === 'loaded'
  const showLoading = status === 'idle' || status === 'loading'
  const showError = status === 'error'
  const showCustomErrorImage = Boolean(errorSrc) && failedErrorImageKey !== errorImageKey
  const previewVisible = previewSourceKey === sourceKey

  const handleImageClick = useLatestCallback((event: React.MouseEvent<HTMLImageElement>) => {
    onClick?.(event)
    if (previewable && isLoaded) setPreviewSourceKey(sourceKey)
  })

  const handlePreviewClose = useLatestCallback(() => {
    setPreviewSourceKey(undefined)
  })

  const handleErrorRetryClick = useLatestCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (!retryOnClick) return

    event.preventDefault()
    event.stopPropagation()
    retry()
  })

  const handleErrorRetryKeyDown = useLatestCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!retryOnClick || event.repeat) return
    if (event.key !== 'Enter' && event.key !== ' ') return

    event.preventDefault()
    event.stopPropagation()
    retry()
  })

  const imgElementKey = attempt === 0
    ? sourceKey
    : `${sourceKey}:${attempt}`

  const previewInitialIndex = previewImages && previewImages.length > 0
    ? Math.max(previewImages.indexOf(src), 0)
    : 0
  const previewProps: PreviewImgProps = {
    src: previewImages && previewImages.length > 0
      ? previewImages
      : src || resolvedSource?.src || '',
    initialIndex: previewInitialIndex,
    showThumbnails,
    maskClosable: previewMaskClosable,
    toolbar: previewToolbar,
    onClose: handlePreviewClose,
  }

  // --- 渲染逻辑 ---
  return (
    <>
      <motion.div
        className={ cn(
          'lazy-img-container relative overflow-hidden select-none',
          keepAspect
            ? 'aspect-square w-full'
            : 'size-full',
          className,
        ) }
        layout={ layout }
        layoutId={ layoutId }
        style={ style }
      >
        <div className="relative flex size-full items-center justify-center overflow-hidden">
          { /* Actual Image */ }
          <motion.img
            key={ imgElementKey }
            { ...imgProps }
            ref={ setImgRef }
            src={ shouldRequest
              ? resolvedSource?.src || undefined
              : undefined }
            srcSet={ shouldRequest
              ? resolvedSource?.srcSet
              : undefined }
            sizes={ shouldRequest
              ? resolvedSource?.sizes
              : undefined }
            alt={ imgProps.alt || 'Lazy loaded image' }
            decoding={ decoding }
            className={ cn(
              'absolute inset-0 size-full object-cover transition-[filter] duration-200',
              isLoaded
                ? 'visible blur-0'
                : 'invisible blur-sm',
              { 'cursor-zoom-in': previewable && isLoaded },
              imgClassName,
            ) }
            style={ {
              ...imgStyle,
            } }
            onClick={ handleImageClick }
            onLoad={ handleLoad }
            onError={ handleError }
          />

          { /* Optional Children Overlay */ }
          { children }
        </div>

        { /* Loading Placeholder */ }
        { showLoading && (
          <div className="absolute inset-0 z-5 flex flex-col items-center justify-center">
            { loading || (
              <Loading
                loading={ showLoading }
                skeletonProps={ {
                  className: mergedRadiusClass,
                } }
                variant="skeleton"
              />
            ) }
            { loadingText && <span className="text-text2 mt-1 text-xs">{ loadingText }</span> }
          </div>
        ) }

        { /* Error Placeholder */ }
        { showError && (
          <div
            role={ retryOnClick
              ? 'button'
              : undefined }
            tabIndex={ retryOnClick
              ? 0
              : undefined }
            aria-label={ retryOnClick
              ? (errorText || 'Retry loading image')
              : undefined }
            className={ cn(
              'absolute inset-0 z-5 flex flex-col items-center justify-center text-center',
              retryOnClick && 'cursor-pointer transition-opacity hover:opacity-80',
            ) }
            onClick={ retryOnClick
              ? handleErrorRetryClick
              : undefined }
            onKeyDown={ retryOnClick
              ? handleErrorRetryKeyDown
              : undefined }
          >
            { showCustomErrorImage
              ? (
                <img
                  key={ errorImageKey }
                  src={ errorSrc }
                  alt=""
                  decoding="async"
                  className="size-12"
                  style={ imgStyle }
                  onError={ () => setFailedErrorImageKey(errorImageKey) }
                />
              )
              : (
                <ImageOff
                  aria-hidden="true"
                  className="text-text2 size-10"
                  strokeWidth={ 1.5 }
                />
              ) }
            { errorText && <span className="text-text2 mt-1 px-2 text-xs">{ errorText }</span> }
          </div>
        ) }
      </motion.div>

      { /* Preview Component */ }
      { previewVisible && isLoaded && (
        renderPreview?.(previewProps) ?? <PreviewImg { ...previewProps } />
      ) }
    </>
  )
})

LazyImg.displayName = 'LazyImg'

export type {
  LazyImgProps,
  LazyImgResolveContext,
  LazyImgResolvedSource,
  LazyImgResolveReason,
  LazyImgSource,
  LazyImgSourceErrorContext,
} from './types'
