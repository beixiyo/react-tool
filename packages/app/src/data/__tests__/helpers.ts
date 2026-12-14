import { vi } from 'vitest'
import type { SnapshotStorage } from '..'

export function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok
    reject = fail
  })
  return { promise, resolve, reject }
}

export function memory(): SnapshotStorage {
  let data = new Map<string, unknown>()
  let pending: Promise<unknown> = Promise.resolve()
  return {
    read: async (keys) => {
      await pending
      return keys.map((key) => data.get(key))
    },
    transaction: (run) => {
      const result = pending.then(async () => {
        const draft = new Map(data)
        const value = await run({
          get: async (key) => draft.get(key),
          set: async (key, next) => {
            draft.set(key, next)
          },
          deleteRange: async ({ start, end }) => {
            for (const key of draft.keys()) {
              if (key >= start && key < end) draft.delete(key)
            }
          },
        })
        data = draft
        return value
      })
      pending = result.catch(() => {})
      return result
    },
    close: vi.fn(),
  }
}
