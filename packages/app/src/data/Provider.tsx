import { QueryClientProvider } from '@tanstack/react-query'
import { memo, type ReactNode, useSyncExternalStore } from 'react'
import type { DataWorkspace } from './workspace'

function Provider<T>({ workspace, fallback, children }: ProviderProps<T>) {
  const runtime = useSyncExternalStore(workspace.subscribe, workspace.getSnapshot, () => undefined)
  if (!runtime) return fallback
  if (runtime.type === 'error') throw runtime.error

  return (
    <QueryClientProvider client={ runtime.session.client }>
      { children(runtime.value) }
    </QueryClientProvider>
  )
}

/** 订阅工作区，在上次会话释放且本次首屏恢复完成后展示页面 */
export const DataProvider = memo(Provider) as typeof Provider

interface ProviderProps<T> {
  /** 由 createDataWorkspace 在页面组件外创建，同一工作区重复进入时复用 */
  workspace: DataWorkspace<T>
  /** 等待旧会话关闭或首屏恢复时展示的内容 */
  fallback?: ReactNode
  children: (value: T) => ReactNode
}
