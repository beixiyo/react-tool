import { act, fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createDataSession, createDataWorkspace, DataProvider, type SnapshotStorage } from '..'
import { deferred, memory } from './helpers'

describe('工作区交接', () => {
  it('离开后立即重进，先完成待写入的修改并关库，再从磁盘恢复', async () => {
    const storage = memory()
    const write = deferred<void>()
    const events: string[] = []
    const workspace = createDataWorkspace(() => {
      events.push('打开')
      const session = createDataSession({
        storage: {
          ...storage,
          async transaction(run) {
            await write.promise
            const result = await storage.transaction(run)
            events.push('写入')
            return result
          },
          close: () => events.push('关库'),
        },
      })
      const value = {
        title: '初稿',
        save: () => session.persist([{ key: 'title', merge: () => '定稿' }]),
      }
      const startup = [{
        async restoreFirstPageFromDisk(store: SnapshotStorage) {
          const [title] = await store.read(['title'])
          if (typeof title === 'string') value.title = title
        },
      }]
      return { session, startup, value }
    })
    const page = (
      <DataProvider workspace={ workspace } fallback="恢复中">
        { ({ title, save }) => <button type="button" onClick={ save }>{ title }</button> }
      </DataProvider>
    )

    const first = render(page, { reactStrictMode: true })
    fireEvent.click(await first.findByText('初稿'))
    first.unmount()
    const second = render(page, { reactStrictMode: true })
    expect(second.getByText('恢复中')).toBeTruthy()
    await act(async () => write.resolve())
    expect(await second.findByText('定稿')).toBeTruthy()
    expect(events).toEqual(['打开', '写入', '关库', '打开'])
    second.unmount()
  })

  it('同一工作区共享会话，最后一个订阅离开才释放，等待期间离开不会再打开', async () => {
    const closing = deferred<void>()
    const open = vi.fn(() => {
      const session = createDataSession({})
      session.onDispose(() => closing.promise)
      return { session, startup: [], value: '已就绪' }
    })
    const workspace = createDataWorkspace(open)
    const page = <DataProvider workspace={ workspace } fallback="等待中">{ (value) => value }</DataProvider>
    const first = render(page)
    await first.findByText('已就绪')
    const second = render(page)
    first.unmount()
    expect(second.getByText('已就绪')).toBeTruthy()
    const { session } = open.mock.results[0].value
    expect(session.signal.aborted).toBe(false)
    second.unmount()
    expect(session.signal.aborted).toBe(true)

    const transient = render(page)
    expect(transient.getByText('等待中')).toBeTruthy()
    transient.unmount()
    await act(async () => closing.resolve())
    expect(open).toHaveBeenCalledOnce()
  })
})
