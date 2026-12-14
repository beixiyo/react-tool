import { isNum, isRecord, isStr } from '@jl-org/tool'
import { describe, expect, it, vi } from 'vitest'
import { createDataSession, defineTable, defineView, type WriteResponse } from '..'
import { deferred, memory } from './helpers'

const design = { taskId: '101', tagId: 'design', enabled: true }
const release = { ...design, tagId: 'release' }
const getPrimaryKey = (link: Link) => [link.taskId, link.tagId] as const

function open(storage = memory()) {
  const session = createDataSession({ storage })
  const links = defineTable<Link>(session, {
    name: 'taskTags',
    getPrimaryKey,
    validate: (raw): raw is Link =>
      isRecord(raw) && (isStr(raw.taskId) || isNum(raw.taskId))
      && isStr(raw.tagId) && typeof raw.enabled === 'boolean',
  })
  return { session, links }
}

describe('联合主键', () => {
  it('同一绑定的不同主键数组共用写队列，同任务的另一标签可独立修改', async () => {
    const { session, links } = open()
    links.applyConfirmedRows([design, release], 'queryResult')
    const first = deferred<WriteResponse<Link>>()
    const send = vi.fn(async (link: Link): Promise<WriteResponse<Link>> => ({ type: 'confirmed', data: link }))
      .mockReturnValueOnce(first.promise)
    const save = links.command<Link>({ getPrimaryKey, optimistic: (_, input) => input, request: send })
    const pending = save({ ...design, enabled: false })
    const next = save({ ...design })
    await save({ ...release, enabled: false })

    expect(send).toHaveBeenCalledTimes(2)
    expect(links.get(['101', 'design'])?.pending).toHaveLength(2)
    expect(links.confirmed(['101', 'release'])?.enabled).toBe(false)
    first.resolve({ type: 'confirmed', data: { ...design, enabled: false } })
    await Promise.all([pending, next])
    expect(links.confirmed(['101', 'design'])).toEqual(design)
    expect(send).toHaveBeenCalledTimes(3)
    await session.dispose()
  })

  it('首屏和未归位的绑定按完整主键恢复，清理覆盖所有字段组合', async () => {
    const storage = memory()
    const workspace = () => {
      const { session, links } = open(storage)
      const view = defineView(links, {
        key: ['enabled'],
        matches: (link) => link.enabled,
        fetch: async () => ({ items: [design], next: null, total: 1 }),
      })
      return { session, links, view }
    }
    const warm = workspace()
    await warm.session.client.fetchInfiniteQuery(warm.view.queryOptions)
    warm.links.applyConfirmedRows([{ ...release, enabled: false }], 'queryResult')
    warm.links.applyConfirmedRows([release], 'writeConfirmation')
    await warm.session.dispose()

    const { session, links, view } = workspace()
    await session.restoreFromDisk([view])
    const pages = session.client.getQueryData(view.queryOptions.queryKey)?.pages ?? []
    const { items, total } = view.buildListResult(pages, [...links.collection.values()])
    expect(items.map((row) => row.data)).toEqual([design, release])
    expect(total).toBe(2)
    expect(items.map((row) => JSON.parse(row.key))).toEqual([
      ['taskTags', 'row', '101', 'design'],
      ['taskTags', 'row', '101', 'release'],
    ])
    expect(await session.clearDiskCache('taskTags')).toBe(true)
    expect(await storage.read(items.map((row) => row.key))).toEqual([undefined, undefined])
    await session.dispose()
  })

  it('区分字段边界和类型，拒绝重复主键、非法字段和指向其他行的回执', async () => {
    const { session, links } = open()
    expect(links.storageKey(['a:b', 'c'])).not.toBe(links.storageKey(['a', 'b:c']))
    expect(links.storageKey([0, 'design'])).not.toBe(links.storageKey(['0', 'design']))
    expect(() => links.applyConfirmedRows([design, { ...design }], 'queryResult')).toThrow('Duplicate row keys')
    expect(() => links.applyConfirmedRows([design, { ...release, taskId: NaN }], 'queryResult')).toThrow()
    expect(links.get(getPrimaryKey(design))).toBeUndefined()

    links.applyConfirmedRows([design], 'queryResult')
    const save = links.command<Link>({ getPrimaryKey, request: async () => ({ type: 'confirmed', data: release }) })
    await expect(save(design)).rejects.toThrow('Invalid taskTags row')
    expect(links.confirmed(getPrimaryKey(design))).toEqual(design)
    expect(links.get(getPrimaryKey(release))).toBeUndefined()
    await session.dispose()
  })
})

interface Link {
  taskId: string | number
  tagId: string
  enabled: boolean
}
