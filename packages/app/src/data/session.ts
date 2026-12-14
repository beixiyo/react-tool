import { type DefaultOptions, QueryClient } from '@tanstack/react-query'
import { commitSnapshot, type SnapshotBatch, type SnapshotStorage, type SnapshotWrite } from './storage'

export function createDataSession({ storage, onEvent, defaultOptions }: SessionOptions) {
  const client = new QueryClient({ defaultOptions })
  const controller = new AbortController()
  const { signal } = controller
  const cleanups: Array<() => Promise<void>> = []
  let writes = Promise.resolve(true)
  let closing: Promise<void> | undefined

  function report(event: DataEvent) {
    try {
      onEvent?.(event)
    }
    catch { /* 观察者不参与请求和事务 */ }
  }

  // 清理与备份共用队列，避免清理前已排队的写入在清理后才落盘
  function enqueue(batch: SnapshotBatch) {
    if (!storage || signal.aborted) return Promise.resolve(false)
    writes = writes
      .then(async () => {
        await commitSnapshot(storage, batch)
        if (batch.type === 'persist') {
          report({ type: 'persisted', keys: batch.entries.map((entry) => entry.key) })
        }
        return true
      })
      .catch((error) => {
        report({ type: 'storageError', error })
        return false
      })
    return writes
  }

  function persist(entries: SnapshotWrite[]) {
    // 只捕获不可变的已确认快照，不能在排到队首时再从可见集合取值
    if (entries.length) void enqueue({ type: 'persist', entries })
  }

  /**
   * 从磁盘并行恢复指定视图的首屏。单个视图恢复失败不影响其他视图
   * @param views 启动时需要恢复的视图
   * @param budgetMs 最长等待时间（毫秒），默认 600。超时后忽略迟到的恢复结果
   */
  async function restoreFromDisk(views: RestorableView[], budgetMs = 600) {
    if (!storage || signal.aborted) return
    const startup = new AbortController()
    const timeout = setTimeout(() => startup.abort(), budgetMs)
    const stop = () => startup.abort()
    signal.addEventListener('abort', stop)

    try {
      await Promise.race([
        Promise.all(views.map((view) =>
          view.restoreFirstPageFromDisk(storage, startup.signal).catch((error) => {
            if (!startup.signal.aborted) report({ type: 'storageError', error })
          })
        )),
        new Promise<void>((resolve) => startup.signal.addEventListener('abort', () => resolve(), { once: true })),
      ])
    }
    finally {
      clearTimeout(timeout)
      signal.removeEventListener('abort', stop)
    }
  }

  function dispose() {
    if (closing) return closing
    controller.abort()
    client.clear()
    // 任一清理任务失败也不能提前关库，否则下次进入可能读不到已入队的修改
    closing = Promise.allSettled([
      writes,
      ...cleanups.map((cleanup) => Promise.resolve().then(cleanup)),
    ]).then((results) => {
      storage?.close()
      const failure = results.find((result) => result.status === 'rejected')
      if (failure) throw failure.reason
    })
    return closing
  }

  return {
    client,
    signal,
    report,
    persist,
    /**
     * 只清除指定表的行和分页备份，不影响当前页面或在途请求。后续确认的数据仍可写盘
     * @param name 定义表时传入的表名，不是视图名或主键
     * @returns 清理事务提交后返回 true；未启用存储、会话已释放或清理失败时返回 false
     */
    clearDiskCache(name: string) {
      return enqueue({ type: 'clear', name })
    },
    restoreFromDisk,
    dispose,
    onDispose(cleanup: () => Promise<void>) {
      cleanups.push(cleanup)
    },
    async inspect(key: string) {
      await writes
      if (!storage || signal.aborted) return

      const [value] = await storage.read([key])
      return value
    },
  }
}

export type DataSession = ReturnType<typeof createDataSession>

export type DataEvent =
  | { type: 'persisted'; keys: string[] }
  | { type: 'storageError'; error: unknown }
  | { type: 'restored' | 'stale'; key: string }

interface SessionOptions {
  storage?: SnapshotStorage
  onEvent?: (event: DataEvent) => void
  defaultOptions?: DefaultOptions
}

interface RestorableView {
  restoreFirstPageFromDisk: (storage: SnapshotStorage, signal: AbortSignal) => Promise<void>
}
