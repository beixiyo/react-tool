import { defineDatabase } from '@jl-org/tool'
import { storageKeys } from './keys'

/** 使用独立的 IndexedDB 数据库保存快照，数据库名应区分账号、工作区和不兼容的结构版本 */
export function createIndexedStorage(name: string): SnapshotStorage {
  const db = defineDatabase<{ snapshots: { key: string; value: unknown } }>({ name, stores: { snapshots: {} } })
  return {
    read: (keys) =>
      db.transaction(
        'snapshots',
        'readonly',
        ({ store }) => Promise.all(keys.map((key) => store('snapshots').get(key))),
      ),
    transaction: (run) =>
      db.transaction('snapshots', 'readwrite', ({ store }) => {
        const records = store('snapshots')
        return run({
          get: records.get,
          set: records.set,
          deleteRange: ({ start, end }) => records.delete(IDBKeyRange.bound(start, end, false, true)),
        })
      }),
    close: db.close,
  }
}

/** 将一次备份或清理放在同一个事务里，避免实体和分页索引只更新一半 */
export function commitSnapshot(storage: SnapshotStorage, batch: SnapshotBatch) {
  return storage.transaction(async (tx) => {
    if (batch.type === 'clear') {
      if (!tx.deleteRange) throw new Error('Snapshot storage does not support range deletion')
      for (const range of storageKeys.resourceRanges(batch.name)) await tx.deleteRange(range)
      return
    }

    // 同一批次可能多次修改同一分页索引，后一次合并必须读到前一次的结果
    for (const { key, merge } of batch.entries) {
      const current = await tx.get(key)
      const next = merge(current)
      if (!Object.is(next, current)) await tx.set(key, next)
    }
  })
}

export interface SnapshotStorage {
  /** 按输入顺序批量读取，缺失的键返回 undefined */
  read: (keys: string[]) => Promise<unknown[]>
  /**
   * 在同一读写事务内执行回调。成功提交后返回回调结果，失败时整批回滚
   * 回调只能等待当前事务内的读写，等待网络等外部异步操作可能让 IndexedDB 提前提交
   */
  transaction: <R>(run: (tx: SnapshotTransaction) => Promise<R>) => Promise<R>
  close: () => void
}

/** 仅在当前事务回调内有效，读取能看到本事务此前的写入 */
export interface SnapshotTransaction {
  get: (key: string) => Promise<unknown>
  set: (key: string, value: unknown) => Promise<void>
  /** 仅清理资源备份时需要。按字符串顺序删除 [start, end) 范围内的键 */
  deleteRange?: (range: { start: string; end: string }) => Promise<void>
}

export type SnapshotBatch =
  | { type: 'persist'; entries: SnapshotWrite[] }
  | { type: 'clear'; name: string }

export interface SnapshotWrite {
  key: string
  /** 基于事务内的最新值计算快照。无需写入时返回原值，不要原地修改 */
  merge: (current: unknown) => unknown
}
