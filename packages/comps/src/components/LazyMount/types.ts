import type { ComponentPropsWithoutRef, ComponentType, NamedExoticComponent, ReactNode } from 'react'

/** 支持直接返回组件或 `{ default: Component }` 模块对象 */
export type LazyComponentLoader<T extends ComponentType<any>> = () => Promise<T | { default: T }>

/** 带预热与状态查询能力的懒加载组件 */
export type PreloadableComponent<T extends ComponentType<any>> =
  & NamedExoticComponent<ComponentPropsWithoutRef<T>>
  & {
    /** 提前加载并缓存目标组件，失败后允许重试 */
    preload: () => Promise<T>
    /** 目标组件是否已加载进内存 */
    isLoaded: () => boolean
  }

/** 单向锁存延迟挂载门控属性 */
export type LazyMountProps = {
  /**
   * 首次为 `true` 时挂载子树，后续回落仍保持常驻；不传则默认立即挂载
   * @default true
   */
  when?: boolean
  /**
   * 懒加载挂起期间的占位节点
   * @default null
   */
  fallback?: ReactNode
  children?: ReactNode
}
