'use client'

import { isObj } from '@jl-org/tool'
import type { ComponentPropsWithoutRef, ComponentType } from 'react'
import { createElement, lazy, memo, useRef } from 'react'
import type { LazyComponentLoader, PreloadableComponent } from '../types'

function unwrapComponent<T extends ComponentType<any>>(mod: T | { default: T }): T {
  return isObj(mod) && 'default' in mod
    ? mod.default
    : mod
}

/**
 * 创建可预热的懒加载组件
 *
 * - 同时支持 `() => import('./Comp')` 与 `() => import('./Comp').then((m) => m.Comp)` 具名导出
 * - `preload()` 完成后新挂载实例直接同步渲染真实组件，规避 `React.lazy` 首帧挂起与 300ms fallback 节流
 * - 实例挂载时若尚未预热完成，该实例周期内固定走 `React.lazy`，避免加载后切换组件类型导致子树卸载重建
 *
 * @example
 * ```tsx
 * // 1. 声明可预热懒加载组件
 * const DetailPanel = lazyPreload(() => import('./DetailPanel').then((m) => m.default))
 *
 * // 2. 在悬停、路由进入或空闲期提前预热
 * DetailPanel.preload()
 *
 * // 3. 配合 LazyMount / Suspense 渲染：预热完同帧直挂，未完成降级 fallback
 * <LazyMount when={ open } fallback={ <Skeleton /> }>
 *   <DetailPanel />
 * </LazyMount>
 * ```
 */
export function lazyPreload<T extends ComponentType<any>>(
  loader: LazyComponentLoader<T>,
): PreloadableComponent<T> {
  type Props = ComponentPropsWithoutRef<T>
  let resolved: T | null = null
  let inFlight: Promise<T> | null = null

  const preload = (): Promise<T> => {
    if (resolved) return Promise.resolve(resolved)

    inFlight ??= loader()
      .then((mod) => {
        resolved = unwrapComponent(mod)
        return resolved
      })
      .catch((error) => {
        inFlight = null
        throw error
      })

    return inFlight
  }

  const LazyFallback = lazy(() => preload().then((defaultExport) => ({ default: defaultExport })))

  const Wrapper = memo((props: Props) => {
    const directRef = useRef<ComponentType<Props> | null | undefined>(undefined)
    if (directRef.current === undefined) {
      directRef.current = resolved as ComponentType<Props> | null
    }

    const Target = directRef.current ?? (LazyFallback as unknown as ComponentType<Props>)
    return createElement(Target, props)
  })

  return Object.assign(Wrapper, {
    preload,
    isLoaded: () => resolved !== null,
  })
}
