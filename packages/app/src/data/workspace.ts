import type { DataSession } from './session'

/**
 * 为同一账号和工作区创建一个可重复挂载的会话管理器。实例应保留在页面组件之外
 * 首次订阅时才打开会话，最后一个订阅离开时开始释放。再次进入会等待上次释放完成
 * @param open 每次启动时创建新的会话、首屏视图和业务数据
 */
export function createDataWorkspace<T>(open: () => WorkspaceRuntime<T>) {
  const listeners = new Set<() => void>()
  let state: WorkspaceState<T> | undefined
  let closing = Promise.resolve()

  async function start() {
    await closing
    // 等待期间可能已离开，也可能有另一次挂载先启动了同一个工作区
    if (!listeners.size || state) return

    let session: DataSession | undefined
    try {
      const runtime = open()
      session = runtime.session
      state = { type: 'restoring', session }
      await session.restoreFromDisk(runtime.startup)
      if (session.signal.aborted) return
      state = { type: 'ready', session, value: runtime.value }
    }
    catch (error) {
      if (session?.signal.aborted) return
      state = { type: 'error', session, error }
    }
    for (const notify of listeners) notify()
  }

  function subscribe(notify: () => void) {
    listeners.add(notify)
    if (listeners.size === 1) void start()

    return () => {
      if (!listeners.delete(notify) || listeners.size) return
      const session = state?.session
      state = undefined
      if (session) {
        closing = session.dispose().catch((error) => {
          console.error('Failed to dispose data session', error)
        })
      }
    }
  }

  return {
    subscribe,
    getSnapshot: () =>
      state?.type === 'restoring'
        ? undefined
        : state,
  }
}

export type DataWorkspace<T> = ReturnType<typeof createDataWorkspace<T>>

interface WorkspaceRuntime<T> {
  session: DataSession
  startup: Parameters<DataSession['restoreFromDisk']>[0]
  value: T
}

type WorkspaceState<T> =
  | { type: 'restoring'; session: DataSession }
  | { type: 'ready'; session: DataSession; value: T }
  | { type: 'error'; session?: DataSession; error: unknown }
