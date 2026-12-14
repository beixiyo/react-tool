import { isNum, isRecord, isStr } from '@jl-org/tool'
import { hashKey, InfiniteQueryObserver, QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { createDataSession, type DataSession, defineTable, defineView, type Page, type SnapshotStorage, type WriteResponse } from '..'
import { deferred, memory } from './helpers'

function notebook(storage?: SnapshotStorage) {
  const session = createDataSession({
    storage,
    onEvent: () => {
      throw new Error('Observer failure')
    },
  })
  const books = defineTable<Book>(session, {
    name: 'books',
    getPrimaryKey: (book) => [book.isbn],
    revision: (book) => book.version,
    validate: (value): value is Book =>
      isRecord(value) && isStr(value.name)
      && isStr(value.isbn) && isNum(value.version) && Number.isSafeInteger(value.version),
    merge: (a, b) =>
      b.version > a.version
        ? b
        : a,
  })
  const a = { isbn: 'a', name: '甲', version: 1, borrowed: false }
  const b = { ...a, isbn: 'b', name: '乙' }
  const rename = books.command<{ id: string; title: string; request: () => Promise<WriteResponse<Book>> }>({
    label: '改名',
    getPrimaryKey: (input) => [input.id],
    optimistic: (book, input) => ({ ...book, name: input.title }),
    request: (input) => input.request(),
  })
  const page = (version: number, items: Book[]): Page<Book> => ({ version, next: null, items, total: items.length })
  const fetch = vi.fn(async () => page(1, [a]))
  const available = defineView(books, {
    key: ['available'],
    sharedRevision: true,
    matches: (book) => !book.borrowed,
    fetch,
  })
  return { session, books, a, b, rename, available, page, fetch }
}

const firstNote = { id: 'a', title: '甲', archived: false }
const otherNote = { ...firstNote, id: 'b', title: '乙' }

function notesPage(items: Note[], total = items.length): Page<Note> {
  return { items, total, next: null }
}

function defineNotes(session: DataSession, name: string) {
  return defineTable<Note>(session, {
    name,
    getPrimaryKey: (note) => [note.id],
    validate: (raw): raw is Note => isRecord(raw) && isStr(raw.id) && isStr(raw.title) && typeof raw.archived === 'boolean',
  })
}

function notesApp(storage?: SnapshotStorage) {
  const session = createDataSession({ storage })
  const notes = defineNotes(session, 'notes')
  const fetch = vi.fn(async () => notesPage([firstNote, otherNote]))
  const list = defineView(notes, { key: ['active'], matches: (note) => !note.archived, fetch })
  const load = () => session.client.fetchInfiniteQuery(list.queryOptions)
  const getListSummary = () => {
    const pages = session.client.getQueryData(list.queryOptions.queryKey)?.pages ?? []
    const { items, total } = list.buildListResult(pages, [...notes.collection.values()])
    return { ids: items.map((row) => row.data.id), total }
  }
  const save = notes.command<{ note: Note; request?: () => Promise<WriteResponse<Note>> }>({
    label: '编辑',
    getPrimaryKey: ({ note }) => [note.id],
    optimistic: (_, { note }) => note,
    request: async ({ note, request }) =>
      request
        ? request()
        : { type: 'confirmed', data: note },
  })
  return { session, notes, fetch, list, load, getListSummary, save }
}

describe('快照存储', () => {
  it('表名与内部分类同名时，行和分页仍能独立恢复', async () => {
    const storage = memory()
    const open = () => {
      const session = createDataSession({ storage })
      const records = defineNotes(session, 'view')
      const list = defineView(defineNotes(session, 'row'), {
        key: [firstNote.id],
        matches: () => true,
        fetch: async () => notesPage([otherNote]),
      })
      return { session, records, list }
    }

    const warm = open()
    warm.records.applyConfirmedRows([firstNote], 'queryResult')
    await warm.session.client.fetchInfiniteQuery(warm.list.queryOptions)
    await warm.session.dispose()

    const cold = open()
    await cold.session.restoreFromDisk([cold.list])
    expect(await cold.session.inspect(cold.records.storageKey([firstNote.id]))).toEqual(firstNote)
    expect(cold.session.client.getQueryData(cold.list.queryOptions.queryKey)?.pages[0].rowKeys).toEqual([hashKey(['row', 'row', otherNote.id])])
    await cold.session.dispose()
  })

  it('多段视图键可按部分筛选条件批量失效，不影响其他分组', async () => {
    const { session, notes } = notesApp()
    const { client } = session
    const search = (archived: boolean, keyword: string) =>
      defineView(notes, {
        key: ['search', { archived, keyword }],
        matches: (note) => note.archived === archived && note.title.includes(keyword),
        fetch: async () => notesPage([]),
      })
    const first = search(false, '甲')
    const second = search(false, '乙')
    const archive = search(true, '甲')
    for (const view of [first, second, archive]) await client.fetchInfiniteQuery(view.queryOptions)

    await client.invalidateQueries({ queryKey: ['notes', 'view', 'search', { archived: false }], refetchType: 'none' })
    expect(client.getQueryState(first.queryOptions.queryKey)?.isInvalidated).toBe(true)
    expect(client.getQueryState(second.queryOptions.queryKey)?.isInvalidated).toBe(true)
    expect(client.getQueryState(archive.queryOptions.queryKey)?.isInvalidated).toBe(false)
    await session.dispose()
  })

  it('筛选对象字段换序不影响首屏恢复，按资源清理也能删除多段键', async () => {
    const storage = memory()
    const open = (filters: { archived: boolean; keyword: string }) => {
      const session = createDataSession({ storage })
      const list = defineView(defineNotes(session, 'notes'), {
        key: ['search', 'personal', filters] as const,
        matches: (note) => note.archived === filters.archived && note.title.includes(filters.keyword),
        fetch: async () => notesPage([firstNote]),
      })
      return { session, list }
    }
    const warm = open({ keyword: '甲', archived: false })
    await warm.session.client.fetchInfiniteQuery(warm.list.queryOptions)
    await warm.session.dispose()

    const cold = open({ archived: false, keyword: '甲' })
    await cold.session.restoreFromDisk([cold.list])
    const { queryKey } = cold.list.queryOptions
    expect(cold.session.client.getQueryData(queryKey)?.pages[0]).toMatchObject({ rowKeys: [hashKey(['notes', 'row', 'a'])], fromDisk: true })
    expect(await cold.session.clearDiskCache('notes')).toBe(true)
    expect(await cold.session.inspect(hashKey(queryKey))).toBeUndefined()
    await cold.session.dispose()
  })

  it('按资源名批量失效只命中该资源，失效和移除查询都不删除磁盘备份', async () => {
    const { session, notes, list, load } = notesApp(memory())
    const { client } = session
    const all = defineView(notes, { key: ['all'], matches: () => true, fetch: async () => notesPage([firstNote]) })
    const archive = defineView(defineNotes(session, 'notes-archive'), {
      key: ['all'],
      matches: () => true,
      fetch: async () => notesPage([otherNote]),
    })
    await load()
    await client.fetchInfiniteQuery(all.queryOptions)
    await client.fetchInfiniteQuery(archive.queryOptions)

    await client.invalidateQueries({ queryKey: ['notes'], refetchType: 'none' })
    expect(client.getQueryState(list.queryOptions.queryKey)?.isInvalidated).toBe(true)
    expect(client.getQueryState(all.queryOptions.queryKey)?.isInvalidated).toBe(true)
    expect(client.getQueryState(archive.queryOptions.queryKey)?.isInvalidated).toBe(false)
    client.removeQueries({ queryKey: ['notes'] })
    expect(await session.inspect(hashKey(list.queryOptions.queryKey))).toMatchObject({ rowKeys: [notes.storageKey(['a']), notes.storageKey(['b'])] })
    expect(await session.inspect(notes.storageKey(['a']))).toEqual(firstNote)
    await session.dispose()
  })

  it('清理在已排队的写入后执行，保留页面和在途请求，重读成功后可重新备份', async () => {
    const { session, notes, list, fetch, load, getListSummary } = notesApp(memory())
    await load()
    const delayed = deferred<Page<Note>>()
    fetch.mockReturnValueOnce(delayed.promise)
    const reading = load()
    const extra = { ...firstNote, id: '未列出的实体' }
    notes.applyConfirmedRows([extra], 'queryResult')

    expect(await session.clearDiskCache('notes')).toBe(true)
    expect(await session.inspect(notes.storageKey([extra.id]))).toBeUndefined()
    expect(await session.inspect(notes.storageKey(['a']))).toBeUndefined()
    expect(await session.inspect(hashKey(list.queryOptions.queryKey))).toBeUndefined()
    expect(getListSummary()).toEqual({ ids: ['a', 'b'], total: 2 })
    expect(notes.confirmed(['a'])).toEqual(firstNote)

    delayed.resolve(notesPage([otherNote]))
    await reading
    expect(await session.inspect(notes.storageKey(['b']))).toEqual(otherNote)
    expect(await session.inspect(hashKey(list.queryOptions.queryKey))).toMatchObject({ rowKeys: [notes.storageKey(['b'])] })
    await session.dispose()
  })

  it('清理不依赖已加载的记录，不误删同前缀资源，已释放的会话不能再清理备份', async () => {
    const storage = memory()
    const older = notesApp(storage)
    await older.load()
    const special = defineNotes(older.session, '__data')
    const sibling = defineNotes(older.session, '__data-extra')
    special.applyConfirmedRows([firstNote], 'queryResult')
    sibling.applyConfirmedRows([otherNote], 'queryResult')
    expect(await older.session.inspect(special.storageKey(['a']))).toEqual(firstNote)
    await older.session.dispose()

    const newer = createDataSession({ storage })
    expect(await newer.clearDiskCache('__data')).toBe(true)
    expect(await newer.inspect(special.storageKey(['a']))).toBeUndefined()
    expect(await newer.inspect(sibling.storageKey(['b']))).toEqual(otherNote)
    expect(await older.session.clearDiskCache('notes')).toBe(false)
    expect(await newer.inspect(older.notes.storageKey(['a']))).toEqual(firstNote)
    await newer.dispose()
  })

  it('只读会话不写盘，失败批次整批回滚，后续同键写入仍按顺序合并', async () => {
    const storage = memory()
    const transaction = vi.spyOn(storage, 'transaction')
    const session = createDataSession({ storage })
    const key = 'count'
    const increment = { key, merge: (value: unknown) => Number(value ?? 0) + 1 }

    expect(await session.inspect(key)).toBeUndefined()
    expect(transaction).not.toHaveBeenCalled()
    session.persist([increment, {
      key,
      merge: () => {
        throw new Error('Merge failed')
      },
    }])
    expect(await session.inspect(key)).toBeUndefined()
    session.persist([increment, increment])
    expect(await session.inspect(key)).toBe(2)
    await session.dispose()
  })
})

describe('无版本接口', () => {
  it('分页跨过写入时只丢弃过期行，不影响同页其它实体、磁盘和后续正常刷新', async () => {
    const { session, notes, fetch, load, save } = notesApp(memory())
    await load()
    const slow = deferred<Page<Note>>()
    fetch.mockReturnValueOnce(slow.promise)
    const reading = load()
    const edited = { ...firstNote, title: '保存成功' }
    await save({ note: edited })
    slow.resolve(notesPage([firstNote, { ...otherNote, title: '远端编辑' }]))
    await reading
    expect(notes.confirmed(['a'])).toEqual(edited)
    expect(notes.confirmed(['b'])?.title).toBe('远端编辑')
    expect(await session.inspect(notes.storageKey(['a']))).toEqual(edited)
    expect(fetch).toHaveBeenCalledTimes(2)
    await load()
    expect(notes.confirmed(['a'])).toEqual(firstNote)
    await session.dispose()
  })

  it('写入中不接收普通分页的覆盖，仅 ID 校验失败只重读，读到旧标题也结束预测', async () => {
    const { session, notes, load, fetch, save } = notesApp()
    await load()
    const read = vi.fn(async () => firstNote).mockRejectedValueOnce(new Error('503'))
    const request = vi.fn(async () => ({ type: 'accepted' as const, read }))
    const saving = save({ note: { ...firstNote, title: '预测' }, request })
    await vi.waitFor(() => expect(notes.get(['a'])?.pending[0]?.phase).toBe('checkFailed'))
    fetch.mockResolvedValueOnce(notesPage([{ ...firstNote, title: '普通分页' }]))
    await load()
    expect(notes.confirmed(['a'])).toEqual(firstNote)
    expect(notes.get(['a'])?.data.title).toBe('预测')
    notes.retryCheck(['a'])
    await saving
    expect(notes.get(['a'])).toMatchObject({ data: firstNote, pending: [] })
    expect(request).toHaveBeenCalledOnce()
    expect(read).toHaveBeenCalledTimes(2)
    await session.dispose()
  })

  it('旧分页不能清除新迁移；刷新失败后冷启动恢复净变化，下一次成功刷新才吸收', async () => {
    const store = memory()
    const warm = notesApp(store)
    warm.fetch.mockResolvedValueOnce(notesPage([firstNote, otherNote], 8))
    await warm.load()
    const delayed = deferred<Page<Note>>()
    warm.fetch.mockReturnValueOnce(delayed.promise)
    const pending = warm.load()
    await warm.save({ note: { ...firstNote, archived: true } })
    delayed.resolve(notesPage([firstNote, otherNote], 8))
    await pending
    expect(warm.getListSummary()).toEqual({ ids: ['b'], total: 7 })
    warm.fetch.mockRejectedValueOnce(new Error('503'))
    await expect(warm.load()).rejects.toThrow('503')
    await warm.session.dispose()

    const cold = notesApp(store)
    await cold.session.restoreFromDisk([cold.list])
    expect(cold.getListSummary()).toEqual({ ids: ['b'], total: 7 })
    expect(cold.notes.get(['b'])?.fromDisk).toBe(true)
    cold.fetch.mockResolvedValueOnce(notesPage([otherNote], 7))
    await cold.load()
    expect(cold.getListSummary()).toEqual({ ids: ['b'], total: 7 })
    expect(cold.notes.get(['b'])?.fromDisk).toBe(false)
    await cold.save({ note: firstNote })
    expect(cold.getListSummary()).toEqual({ ids: ['b', 'a'], total: 8 })
    await cold.session.dispose()

    const restored = notesApp(store)
    await restored.session.restoreFromDisk([restored.list])
    expect(restored.getListSummary()).toEqual({ ids: ['b', 'a'], total: 8 })
    await restored.load()
    expect(restored.getListSummary()).toEqual({ ids: ['a', 'b'], total: 2 })
    await restored.session.dispose()
  })

  it('刷新期间只吸收此前的迁移，跨页重查失败不会撤销当前投影', async () => {
    const { session, save, fetch, list, load, getListSummary } = notesApp()
    fetch.mockResolvedValueOnce({ ...notesPage([firstNote], 8), next: 2 }).mockResolvedValueOnce(notesPage([otherNote], 8))
    await session.client.fetchInfiniteQuery({ ...list.queryOptions, pages: 2 })
    await save({ note: { ...firstNote, archived: true } })
    const delayed = deferred<Page<Note>>()
    fetch.mockReturnValueOnce(delayed.promise).mockRejectedValueOnce(new Error('503'))
    const loading = load()
    await save({ note: { ...otherNote, archived: true } })
    delayed.resolve({ ...notesPage([otherNote], 7), next: 2 })
    await expect(loading).rejects.toThrow('503')
    expect(getListSummary()).toEqual({ ids: [], total: 6 })
    fetch.mockResolvedValueOnce(notesPage([], 6))
    await load()
    expect(getListSummary()).toEqual({ ids: [], total: 6 })
    await session.dispose()
  })

  it('第二页重查失败时，断网重启仍能恢复上次首屏和尚未归位的迁入项', async () => {
    const store = memory()
    const warm = notesApp(store)
    const first = { ...notesPage([firstNote], 5), next: 2 }
    warm.fetch.mockResolvedValueOnce(first).mockResolvedValueOnce(notesPage([otherNote], 5))
    await warm.session.client.fetchInfiniteQuery({ ...warm.list.queryOptions, pages: 2 })
    const incoming = { ...firstNote, id: 'c' }
    warm.notes.applyConfirmedRows([{ ...incoming, archived: true }], 'queryResult')
    await warm.save({ note: incoming })
    warm.fetch.mockResolvedValueOnce({ ...first, total: 6 }).mockRejectedValueOnce(new Error('503'))
    await expect(warm.load()).rejects.toThrow('503')
    expect(warm.getListSummary()).toEqual({ ids: ['a', 'b', 'c'], total: 6 })
    await warm.session.dispose()

    const cold = notesApp(store)
    await cold.session.restoreFromDisk([cold.list])
    expect(cold.getListSummary()).toEqual({ ids: ['a', 'c'], total: 6 })
    await cold.session.dispose()
  })

  it('详情重读等待对应 ID 的提交结束；乱序的读响应和未排序的消息不能直接覆盖新值', async () => {
    const { session, notes, save, fetch, load, list } = notesApp()
    await load()
    const sending = deferred<WriteResponse<Note>>()
    const request = save({ note: firstNote, request: () => sending.promise })
    const earlier = deferred<Note>()
    const read = vi.fn(() => earlier.promise)
    const refresh = notes.refresh(['a'], read)
    expect(read).not.toHaveBeenCalled()
    sending.resolve({ type: 'confirmed', data: firstNote })
    await request
    expect(read).toHaveBeenCalledOnce()
    const next = { ...firstNote, title: '远端更新' }
    await notes.refresh(['a'], async () => next)
    earlier.resolve(firstNote)
    await refresh
    expect(notes.confirmed(['a'])).toEqual(next)
    const observer = new InfiniteQueryObserver(session.client, { ...list.queryOptions, refetchOnMount: false })
    const unsubscribe = observer.subscribe(() => {})
    try {
      const delayed = deferred<Page<Note>>()
      fetch.mockReturnValueOnce(delayed.promise)
      notes.handleServerEvent([firstNote])
      expect(notes.confirmed(['a'])).toEqual(next)
      expect(fetch).toHaveBeenCalledTimes(2)
      delayed.resolve(notesPage([{ ...firstNote, title: '重读结果' }]))
      await vi.waitFor(() => expect(notes.confirmed(['a'])?.title).toBe('重读结果'))
    }
    finally {
      unsubscribe()
      await session.dispose()
    }
  })

  it('仅分页有版本时拒绝旧页，不要求实体提供版本', async () => {
    const { session, notes, fetch, load } = notesApp()
    fetch.mockResolvedValueOnce({ ...notesPage([firstNote]), version: 4 })
    await load()
    fetch.mockResolvedValueOnce({ ...notesPage([{ ...firstNote, title: '旧页' }]), version: 3 })
    await expect(load()).rejects.toThrow('Stale page')
    expect(notes.confirmed(['a'])).toEqual(firstNote)
    await session.dispose()
  })

  it('离开后迟到的分页响应不能覆盖重进后写入的无版本实体和分页', async () => {
    const store = memory()
    const older = notesApp(store)
    const slow = deferred<Page<Note>>()
    older.fetch.mockReturnValueOnce(slow.promise)
    const cancelled = expect(older.load()).rejects.toThrow()
    await older.session.dispose()

    const newer = notesApp(store)
    newer.fetch.mockResolvedValueOnce(notesPage([{ ...firstNote, title: '新会话' }]))
    await newer.load()
    await newer.session.dispose()
    slow.resolve(notesPage([otherNote, firstNote]))
    await cancelled
    const cold = notesApp(store)
    await cold.session.restoreFromDisk([cold.list])
    expect(cold.notes.confirmed(['a'])?.title).toBe('新会话')
    expect(cold.getListSummary()).toEqual({ ids: ['a'], total: 1 })
    await cold.session.dispose()
  })
})

describe('资源会话', () => {
  it('同 ID 按顺序发出，失败仅移除自己的操作；不阻塞其它 ID，写盘不混入预测', async () => {
    const { session, books, a, b, rename } = notebook(memory())
    books.applyConfirmedRows([a, b], 'queryResult')
    const first = deferred<WriteResponse<Book>>()
    const last = deferred<WriteResponse<Book>>()
    const send = vi.fn(() => last.promise)
    const one = rename({ id: 'a', title: '第一次', request: () => first.promise })
    const two = rename({ id: 'a', title: '第二次', request: send })
    await rename({ id: 'b', title: '同时修改', request: async () => ({ type: 'confirmed', data: { ...b, version: 3, name: '已完成' } }) })
    const newer = { ...a, version: 4, name: '远端新值' }
    books.handleServerEvent([newer])
    books.applyConfirmedRows([a], 'queryResult')
    expect(books.get(['b'])?.data.name).toBe('已完成')
    expect(send).not.toHaveBeenCalled()
    expect(books.get(['a'])?.data.name).toBe('第二次')
    expect(await session.inspect(books.storageKey(['a']))).toEqual(newer)
    first.reject(new Error('503'))
    await expect(one).rejects.toThrow('503')
    expect(books.get(['a'])?.data.name).toBe('第二次')
    expect(send).toHaveBeenCalledOnce()
    last.resolve({ type: 'confirmed', data: { ...a, version: 2 } })
    await two
    expect(books.get(['a'])).toMatchObject({ data: newer, pending: [], isOptimistic: false })
    await session.dispose()
  })

  it('分页和实体独立标注磁盘来源，只有同版或更新回流才确认，预测失败恢复原来源', async () => {
    const store = memory()
    const warm = notebook(store)
    const cached = { ...warm.a, version: 3 }
    warm.fetch.mockResolvedValueOnce(warm.page(3, [cached]))
    await warm.session.client.fetchInfiniteQuery(warm.available.queryOptions)
    await warm.session.dispose()

    const { books, a, available, session, rename, fetch, page } = notebook(store)
    await session.restoreFromDisk([available])
    const index = () => session.client.getQueryData(available.queryOptions.queryKey)?.pages[0]
    const row = () => books.get(['a'])
    expect(index()?.fromDisk).toBe(true)
    expect(row()).toMatchObject({ fromDisk: true, isOptimistic: false })
    const response = deferred<WriteResponse<Book>>()
    const pending = rename({ id: 'a', title: '预测', request: () => response.promise })
    expect(row()).toMatchObject({ fromDisk: true, isOptimistic: true })
    books.handleServerEvent([a])
    response.reject(new Error('503'))
    await expect(pending).rejects.toThrow('503')
    expect(row()).toMatchObject({ fromDisk: true, isOptimistic: false })
    books.applyConfirmedRows([cached], 'queryResult')
    expect(row()?.fromDisk).toBe(false)
    expect(index()?.fromDisk).toBe(true)
    fetch.mockResolvedValueOnce(page(3, [cached]))
    await session.client.fetchInfiniteQuery(available.queryOptions)
    expect(index()?.fromDisk).toBeFalsy()
    await session.dispose()
  })

  it('不提供预测函数时保持确认后更新；写盘故障不改变请求结果', async () => {
    const store = memory()
    const { session, books, a } = notebook({
      ...store,
      transaction: async () => {
        throw new Error('Quota exceeded')
      },
    })
    books.applyConfirmedRows([a], 'queryResult')
    const response = deferred<WriteResponse<Book>>()
    const save = books.command<string>({ getPrimaryKey: (id) => [id], request: () => response.promise })
    const pending = save('a')
    expect(books.get(['a'])).toMatchObject({ data: a, isOptimistic: false })
    const fresh = { ...a, name: '正式回执', version: 2 }
    response.resolve({ type: 'confirmed', data: fresh })
    await pending
    expect(books.get(['a'])?.data).toEqual(fresh)
    await session.dispose()
    expect(store.close).toHaveBeenCalledOnce()
  })

  it('仅 ID 的回执校验失败后保留预测，只重试读取，不重发写请求', async () => {
    const { session, books, a, rename } = notebook(memory())
    books.applyConfirmedRows([a], 'queryResult')
    const read = vi.fn(async () => ({ ...a, name: '规范化标题', version: 3 })).mockRejectedValueOnce(new Error('503'))
    const request = vi.fn(async () => ({ type: 'accepted' as const, read }))
    const save = rename({ id: 'a', title: '预测', request })
    await vi.waitFor(() => expect(books.get(['a'])?.pending[0].phase).toBe('checkFailed'))
    expect(await session.inspect(books.storageKey(['a']))).toEqual(a)
    expect(books.get(['a'])?.data.name).toBe('预测')
    books.retryCheck(['a'])
    await save
    expect(request).toHaveBeenCalledOnce()
    expect(read).toHaveBeenCalledTimes(2)
    expect(books.get(['a'])?.data.name).toBe('规范化标题')
    await session.dispose()
  })

  it('默认按服务端跨页顺序展示，改名时原位更新且不重查活跃视图', async () => {
    const { session, books, available, a, b, fetch, page, rename } = notebook()
    const c = { ...a, isbn: 'c', name: '丙' }
    books.applyConfirmedRows([a, b, c], 'queryResult')
    fetch.mockResolvedValueOnce({ ...page(1, [c, a]), total: 3, next: 2 })
      .mockResolvedValueOnce({ ...page(1, [b]), total: 3 })
    const { pages } = await session.client.fetchInfiniteQuery({ ...available.queryOptions, pages: 2 })
    const observer = new InfiniteQueryObserver(session.client, { ...available.queryOptions, refetchOnMount: false })
    const unsubscribe = observer.subscribe(() => {})
    const titles = () => available.buildListResult(pages, [...books.collection.values()]).items.map((row) => row.data.name)

    try {
      expect(titles()).toEqual(['丙', '甲', '乙'])
      const response = deferred<WriteResponse<Book>>()
      const pending = rename({ id: 'b', title: '预测', request: () => response.promise })
      expect(titles()).toEqual(['丙', '甲', '预测'])
      response.resolve({ type: 'confirmed', data: { ...b, name: '已确认', version: 2 } })
      await pending
      expect(titles()).toEqual(['丙', '甲', '已确认'])
      expect(fetch).toHaveBeenCalledTimes(2)
    }
    finally {
      unsubscribe()
      await session.dispose()
    }
  })

  it('提供 compare 时按预测值即时重排，写入被拒绝后恢复原顺序', async () => {
    const { session, books, a, b, page, rename } = notebook()
    const byName = defineView(books, {
      key: ['by-name'],
      matches: () => true,
      compare: (x, y) => x.name.localeCompare(y.name),
      fetch: async () => page(1, [{ ...a, name: 'A' }, { ...b, name: 'B' }]),
    })
    const { pages } = await session.client.fetchInfiniteQuery(byName.queryOptions)
    const ids = () => byName.buildListResult(pages, [...books.collection.values()]).items.map((row) => row.data.isbn)
    const response = deferred<WriteResponse<Book>>()
    const pending = rename({ id: 'a', title: 'Z', request: () => response.promise })
    expect(ids()).toEqual(['b', 'a'])
    expect(pages[0].rowKeys).toEqual([books.storageKey(['a']), books.storageKey(['b'])])
    response.reject(new Error('503'))
    await expect(pending).rejects.toThrow('503')
    expect(ids()).toEqual(['a', 'b'])
    await session.dispose()
  })

  it('同一快照上的计数只计算净变化，拒绝无效页，并防止旧会话回退分页与实体', async () => {
    const store = memory()
    const current = notebook(store)
    const { books, session, available, a, b, fetch, page } = current
    fetch.mockResolvedValueOnce(page(3, [{ ...a, name: '新', version: 3 }, b]))
    const { pages } = await session.client.fetchInfiniteQuery(available.queryOptions)
    const loan = deferred<WriteResponse<Book>>()
    const borrow = books.command<string>({
      label: '借出',
      getPrimaryKey: (id) => [id],
      optimistic: (book) => ({ ...book, borrowed: true }),
      request: () => loan.promise,
    })
    const pending = borrow('a')
    const view = () => available.buildListResult(pages, [...books.collection.values()])
    expect(view().total).toBe(1)
    expect(view().items.map((item) => item.data.isbn)).toEqual(['b'])
    loan.resolve({ type: 'confirmed', data: { ...a, borrowed: true, version: 4 } })
    await pending
    expect(view().total).toBe(1)
    expect(() => books.applyConfirmedRows([{ ...b, version: 5 }, { ...a, version: 6, name: null }], 'queryResult')).toThrow()
    expect(books.confirmed(['b'])).toEqual(b)
    await session.dispose()

    const old = notebook(store)
    await old.session.client.fetchInfiniteQuery(old.available.queryOptions)
    await old.session.dispose()
    const restored = notebook(store)
    await restored.session.restoreFromDisk([restored.available])
    expect(restored.session.client.getQueryData(restored.available.queryOptions.queryKey)?.pages[0]).toMatchObject({
      rowKeys: [restored.books.storageKey(['a']), restored.books.storageKey(['b'])],
      version: 3,
    })
    expect(restored.books.confirmed(['a'])?.borrowed).toBe(true)
    const restoredPages = restored.session.client.getQueryData(restored.available.queryOptions.queryKey)!.pages
    expect(restored.available.buildListResult(restoredPages, [...restored.books.collection.values()]).total).toBe(1)
    await restored.session.dispose()
  })

  it('新迁入成员先追加到末尾，冷启动保留位置，分页刷新后按服务端归位且不重复计数', async () => {
    const store = memory()
    const { session, books, available, b } = notebook(store)
    books.applyConfirmedRows([{ ...b, borrowed: true }], 'queryResult')
    const { pages } = await session.client.fetchInfiniteQuery(available.queryOptions)
    const ids = () => available.buildListResult(pages, [...books.collection.values()]).items.map((row) => row.data.isbn)
    const response = deferred<WriteResponse<Book>>()
    const giveBack = books.command<string>({
      label: '归还',
      getPrimaryKey: (id) => [id],
      optimistic: (book) => ({ ...book, borrowed: false }),
      request: () => response.promise,
    })
    const pending = giveBack('b')
    expect(ids()).toEqual(['a', 'b'])
    response.resolve({ type: 'confirmed', data: { ...b, version: 2 } })
    await pending
    expect(ids()).toEqual(['a', 'b'])
    await session.dispose()

    const cold = notebook(store)
    await cold.session.restoreFromDisk([cold.available])
    const read = () => {
      const pages = cold.session.client.getQueryData(cold.available.queryOptions.queryKey)!.pages
      return cold.available.buildListResult(pages, [...cold.books.collection.values()])
    }
    expect(read().items.map((item) => item.data.isbn)).toEqual(['a', 'b'])
    expect(read().total).toBe(2)
    cold.fetch.mockResolvedValueOnce(cold.page(2, [{ ...b, version: 2 }, cold.a]))
    await cold.session.client.fetchInfiniteQuery(cold.available.queryOptions)
    expect(read().items.map((item) => item.data.isbn)).toEqual(['b', 'a'])
    expect(read().total).toBe(2)
    await cold.session.dispose()
  })

  it('卸载后舍弃迟到的读盘与网络结果，已入队的写入完成后只关库一次', async () => {
    const storage = memory()
    const write = deferred<void>()
    const diskRead = deferred<unknown[]>()
    const { session, books, a, b, available } = notebook({
      ...storage,
      read: () => diskRead.promise,
      transaction: async (run) => {
        await write.promise
        return storage.transaction(run)
      },
    })
    const loading = session.restoreFromDisk([available])
    books.applyConfirmedRows([b], 'queryResult')
    const disposal = session.dispose()
    await loading
    expect(storage.close).not.toHaveBeenCalled()
    diskRead.resolve([{ rowKeys: [books.storageKey(['a'])], next: null, total: 1, version: 1 }])
    expect(() => books.handleServerEvent([a])).toThrow()
    write.resolve()
    await Promise.all([disposal, session.dispose()])
    expect(storage.close).toHaveBeenCalledOnce()
    expect(await storage.read([books.storageKey([b.isbn])])).toEqual([b])
    expect(session.client.getQueryData(available.queryOptions.queryKey)).toBeUndefined()
  })

  it('实体修订号可独立使用，默认不与分页版本比较；仅明确同源时按服务端版本吸收迁移', async () => {
    const { session, books, a, b, available, fetch, page } = notebook()
    const latest = { ...a, version: 12, name: '新标题' }
    const independent = defineView(books, {
      key: ['independent'],
      matches: (book) => !book.borrowed,
      fetch: async () => page(2, [latest]),
    })
    await session.client.fetchInfiniteQuery(independent.queryOptions)
    const noVersion = defineView(books, {
      key: ['unversioned'],
      matches: () => true,
      fetch: async () => ({ items: [a], total: 1, next: null }),
    })
    await session.client.fetchInfiniteQuery(noVersion.queryOptions)
    expect(books.confirmed(['a'])).toEqual(latest)
    fetch.mockResolvedValueOnce(page(2, [latest]))
    await expect(session.client.fetchInfiniteQuery(available.queryOptions)).rejects.toThrow('Invalid page')
    books.applyConfirmedRows([{ ...b, borrowed: true }], 'queryResult')
    books.applyConfirmedRows([{ ...b, version: 14 }], 'writeConfirmation')
    fetch.mockResolvedValueOnce({ ...page(13, [latest]), total: 9 })
    const { pages } = await session.client.fetchInfiniteQuery(available.queryOptions)
    expect(available.buildListResult(pages, [...books.collection.values()]).total).toBe(10)
    await session.dispose()
  })

  it('查询策略按会话隔离，未配置时沿用 TanStack Query 默认值', async () => {
    const plain = createDataSession({})
    const custom = createDataSession({ defaultOptions: { queries: { retry: 1, retryDelay: 0 } } })
    const queryKey = ['books']
    const queryFn = vi.fn(async () => 'ok').mockRejectedValueOnce(new Error('503'))

    try {
      expect(plain.client.getDefaultOptions()).toEqual(new QueryClient().getDefaultOptions())
      await expect(custom.client.fetchQuery({ queryKey, queryFn })).resolves.toBe('ok')
      expect(queryFn).toHaveBeenCalledTimes(2)
      expect(plain.client.getQueryData(queryKey)).toBeUndefined()
    }
    finally {
      await Promise.all([plain.dispose(), custom.dispose()])
    }
  })
})

describe('行操作队列', () => {
  it('订阅回调同步提交的修改也要等前一笔结束，前一笔被拒绝不阻塞后续提交', async () => {
    const { session, notes, save } = notesApp()
    notes.applyConfirmedRows([firstNote], 'queryResult')
    const first = deferred<WriteResponse<Note>>()
    const secondNote = { ...firstNote, title: '第二次' }
    const sent: string[] = []
    let second: Promise<void> | undefined
    const subscription = notes.collection.subscribeChanges(() => {
      subscription.unsubscribe()
      second = save({
        note: secondNote,
        request: async () => {
          sent.push('第二次')
          return { type: 'confirmed', data: secondNote }
        },
      })
    })

    try {
      const saving = save({
        note: { ...firstNote, title: '第一次' },
        request: () => {
          sent.push('第一次')
          return first.promise
        },
      })
      const queued = notes.get(['a'])?.pending
      await Promise.resolve()
      sent.push('拒绝第一次')
      first.reject(new Error('503'))
      await expect(saving).rejects.toThrow('503')
      await second

      expect(sent).toEqual(['第一次', '拒绝第一次', '第二次'])
      expect(queued?.map((op) => op.sequence)).toEqual([1, 2])
      expect(notes.get(['a'])).toMatchObject({ data: secondNote, confirmed: secondNote, pending: [] })
    }
    finally {
      subscription.unsubscribe()
      await session.dispose()
    }
  })

  it('订阅者能看到排队和发送，收到规范化标题时该操作已不在待处理列表中', async () => {
    const { session, notes, save } = notesApp()
    notes.applyConfirmedRows([firstNote], 'queryResult')
    const updates: string[][] = []
    const subscription = notes.collection.subscribeChanges((changes) => {
      for (const { value } of changes) {
        updates.push([value.confirmed.title, value.data.title, ...value.pending.map((op) => op.phase)])
      }
    })

    try {
      await save({
        note: { ...firstNote, title: ' 定稿 ' },
        request: async () => ({ type: 'confirmed', data: { ...firstNote, title: '定稿' } }),
      })
      expect(updates).toEqual([
        ['甲', ' 定稿 ', 'queued'],
        ['甲', ' 定稿 ', 'sending'],
        ['定稿', '定稿'],
      ])
    }
    finally {
      subscription.unsubscribe()
      await session.dispose()
    }
  })
})

type Note = typeof firstNote

interface Book {
  isbn: string
  name: string
  version: number
  borrowed: boolean
}
