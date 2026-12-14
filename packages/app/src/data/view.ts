import { isArr, isNum, isRecord, isStr } from '@jl-org/tool'
import { type InfiniteData, infiniteQueryOptions } from '@tanstack/react-query'
import { queryKeys, storageKeys, type ViewKey } from './keys'
import type { SnapshotStorage, SnapshotWrite } from './storage'
import type { Row, Table } from './table'

/**
 * 在共享表上注册一个独立分页的视图。同一会话中，每张表的同一个视图只注册一次
 * @param table 与其他视图共享的表
 * @param options 视图标识、筛选规则、排序规则和分页请求
 * @returns `queryOptions` 配置分页请求，`restoreFirstPageFromDisk` 从磁盘恢复首屏，`buildListResult` 计算展示列表和总数
 */
export function defineView<T extends object>(table: Table<T>, options: ViewOptions<T>) {
  const { session, getRowKey, revision } = table
  const { matches, compare } = options
  const orderChanged = (before: T, after: T) => compare !== undefined && compare(before, after) !== 0
  const queryKey = queryKeys.view(table.name, options.key)
  const storageKey = storageKeys.view(queryKey)
  const cached = () => session.client.getQueryData<InfiniteData<PageIndex, number>>(queryKey)

  if (options.sharedRevision && !revision) throw new Error('Missing row revision')
  const sharedRevision = options.sharedRevision
    ? revision
    : undefined

  let sequence = 0
  let moves: PendingMove[] = []
  let scheduled = false

  function absorbed(move: PendingMove, first: PageIndex) {
    if (sharedRevision && move.version !== undefined && first.version !== undefined) return move.version <= first.version
    return move.sequence <= (first.confirmedThrough ?? 0)
  }

  // 当前视图自己的分页已经包含这次变更，不能再给自己的总数加一次
  table.onChange((before, after, origin) => {
    if (origin === storageKey) return
    const was = matches(before)
    const now = matches(after)
    if (!was && !now) return
    if (was && now && !orderChanged(before, after)) return

    const move: Move = {
      rowKey: getRowKey(after),
      version: sharedRevision?.(after),
      delta: Number(now) - Number(was),
    }
    const first = cached()?.pages[0]
    if (first) moves = moves.filter((item) => !absorbed(item, first))

    const pending = { ...move, sequence: ++sequence }
    if (!first || !absorbed(pending, first)) {
      moves.push(pending)
      if (!scheduled) {
        scheduled = true
        queueMicrotask(() => {
          scheduled = false
          if (!session.signal.aborted) void session.client.invalidateQueries({ queryKey, exact: true })
        })
      }
    }

    return {
      key: storageKey,
      merge(current) {
        if (!isPageSnapshot(current)) return current
        const saved = current.moves ?? []
        const version = move.version
        if (version !== undefined) {
          if (current.version !== undefined && version <= current.version) return current
          if (saved.some((item) => item.rowKey === move.rowKey && item.version !== undefined && item.version >= version)) return current
        }
        return { ...current, moves: [...saved, move] }
      },
    }
  })

  function saveFirstPage(index: StoredIndex, confirmedThrough: number): SnapshotWrite['merge'] {
    const first = { ...index, confirmedThrough }
    const remaining = moves.filter((move) => !absorbed(move, first)).map(({ rowKey, delta, version }) => ({ rowKey, delta, version }))
    return (current) => {
      if (isPageSnapshot(current) && current.version !== undefined && index.version !== undefined) {
        const version = index.version
        if (current.version > version) return current
        if (sharedRevision && current.moves) {
          return { ...index, moves: current.moves.filter((move) => move.version !== undefined && move.version > version) }
        }
      }
      return { ...index, moves: remaining }
    }
  }

  // 无限查询会逐页请求，但整轮成功才替换缓存。第二页失败时，磁盘也应保留旧首屏和迁移
  const { queryHash } = session.client.defaultQueryOptions({ queryKey })
  let firstPage: { signal: AbortSignal; commit: () => void } | undefined
  const unsubscribe = session.client.getQueryCache().subscribe((event) => {
    if (!firstPage || event.type !== 'updated' || event.query.queryHash !== queryHash) return
    if (event.action.type === 'error') firstPage = undefined
    if (event.action.type !== 'success' || event.action.manual) return

    const pending = firstPage
    firstPage = undefined
    if (pending && !pending.signal.aborted && !session.signal.aborted) pending.commit()
  })
  session.onDispose(async () => {
    firstPage = undefined
    unsubscribe()
  })

  /** 供 useInfiniteQuery 或 fetchInfiniteQuery 使用，查询缓存只保存分页索引 */
  const queryOptions = infiniteQueryOptions({
    queryKey,
    initialPageParam: 1,
    getNextPageParam: (page: PageIndex) => page.next ?? undefined,
    queryFn: async ({ pageParam, signal }): Promise<PageIndex> => {
      // 只吸收发出请求前已确认的迁移。返回时读取 sequence 会误删请求期间的新迁移
      const confirmedThrough = sequence
      const accept = table.beginRead()
      const page = await options.fetch(pageParam, signal)
      signal.throwIfAborted()

      const { version, next, total } = page
      const rows = page.items.map((item) => table.parse(item))
      const index = { rowKeys: rows.map(getRowKey), version, next, total }
      if (
        !isPageSnapshot(index) || (next !== null && next <= pageParam)
        || rows.some((row) => !matches(row))
        || (sharedRevision && (version === undefined || rows.some((row) => sharedRevision(row) > version)))
      ) throw new Error('Invalid page')

      const previous = cached()?.pages[0]?.version
      if (previous !== undefined && version !== undefined && version < previous) throw new Error('Stale page')

      if (pageParam !== 1) {
        accept(rows, { viewKey: storageKey })
        return index
      }

      firstPage = {
        signal,
        commit: () => accept(rows, { viewKey: storageKey, merge: saveFirstPage(index, confirmedThrough) }),
      }
      return { ...index, confirmedThrough }
    },
  })

  /** 由 session.restoreFromDisk 调用，从磁盘恢复当前视图的首屏索引、所需行和未吸收的迁移，不发起网络请求 */
  async function restoreFirstPageFromDisk(storage: SnapshotStorage, signal: AbortSignal) {
    const [backup] = await storage.read([storageKey])
    if (signal.aborted || !isPageSnapshot(backup) || sequence) return

    const { moves: saved = [], ...index } = backup
    const rowKeys = [...new Set([...index.rowKeys, ...saved.filter((move) => move.delta >= 0).map((move) => move.rowKey)])]
    const values = await storage.read(rowKeys)

    if (signal.aborted || cached() || sequence) return
    const rows = values.map((value, i) => table.parse(value, rowKeys[i]))
    table.applyConfirmedRows(rows, 'diskCache')
    // 磁盘仅保存未吸收的操作，恢复后在新会话重新编号
    moves = saved.map((move) => ({ ...move, sequence: ++sequence }))
    session.client.setQueryData(queryKey, { pages: [{ ...index, fromDisk: true }], pageParams: [1] })
    session.report({ type: 'restored', key: storageKey })
  }

  /**
   * 按分页顺序取出共享行，叠加尚未反映在分页中的成员变更和乐观更新
   * @param pages 当前视图已加载的分页索引
   * @param rows 共享表或关联查询提供的当前行
   * @returns `items` 是当前可展示的行，`total` 是整个视图的总数，首屏未加载时为 undefined
   */
  function buildListResult(pages: readonly PageIndex[], rows: readonly Row<T>[]) {
    const first = pages[0]
    // 按分页顺序预留位置。Map 原位更新已有行，新迁入的行追加到末尾
    const slots = new Map<string, Row<T> | undefined>()
    for (const page of pages) {
      for (const rowKey of page.rowKeys) slots.set(rowKey, undefined)
    }

    let count = first?.total ?? 0
    for (const move of moves) {
      if (first && absorbed(move, first)) continue
      count += move.delta
      if (move.delta >= 0) slots.set(move.rowKey, undefined)
    }

    for (const row of rows) {
      let included = slots.has(row.key)
      if (!included && !row.pending.length) continue

      const visible = matches(row.data)
      if (row.pending.length) {
        const base = matches(row.confirmed)
        count += Number(visible) - Number(base)
        if (visible && (!base || orderChanged(row.confirmed, row.data))) included = true
      }
      if (visible && included) slots.set(row.key, row)
    }

    const items = [...slots.values()].filter((row) => row !== undefined)
    if (compare) items.sort((a, b) => compare(a.data, b.data))

    return {
      items,
      total: first
        ? Math.max(items.length, count)
        : undefined,
    }
  }

  return { queryOptions, restoreFirstPageFromDisk, buildListResult }
}

function isVersion(value: unknown): value is number {
  return isNum(value) && Number.isSafeInteger(value) && value >= 0
}

function isPageSnapshot(raw: unknown): raw is PageSnapshot {
  if (!isRecord(raw)) return false
  const { version, rowKeys, total, next, moves } = raw

  return (version === undefined || isVersion(version)) && isArr(rowKeys)
    && rowKeys.every((rowKey) => isStr(rowKey) && rowKey.length > 0) && new Set(rowKeys).size === rowKeys.length
    && isNum(total) && Number.isSafeInteger(total) && total >= rowKeys.length
    && (next === null || (isNum(next) && Number.isSafeInteger(next) && next > 1))
    && (moves === undefined || (isArr(moves) && moves.every((move) =>
      isRecord(move) && isStr(move.rowKey) && move.rowKey.length > 0
      && (move.version === undefined || (isVersion(move.version) && isVersion(version) && move.version > version))
      && isNum(move.delta) && [-1, 0, 1].includes(move.delta)
    )))
}

type PendingMove = Move & { sequence: number }

interface Move {
  /** 确认迁移指向的行，与分页索引共用同一行键 */
  rowKey: string
  /** 仅用于实体与分页共用版本序列的接口 */
  version?: number
  /** 当前视图的成员数变化：迁入 +1，迁出 -1，仅重排 0 */
  delta: number
}

type PageSnapshot = StoredIndex & { moves?: Move[] }
interface StoredIndex {
  /** 当前页按服务端顺序排列的行键，对应 Row.key，不是接口的原始 ID */
  rowKeys: string[]
  /** 下一页页码，必须大于当前页码；末页为 `null` */
  next: number | null
  /** 服务端匹配当前视图的总条数，不是本页条数 */
  total: number
  /** 可选的服务端分页快照版本。默认只用于拒绝同一视图的旧分页 */
  version?: number
}

/** 查询缓存中的分页索引，实体内容由共享表提供 */
export type PageIndex = StoredIndex & {
  /** 发出请求时已确认的最后一条视图迁移序号。仅在本会话内有效，不写入磁盘 */
  confirmedThrough?: number
  /** 该页仍来自启动时恢复的磁盘备份，与单条实体的校验状态相互独立 */
  fromDisk?: true
}

/** 服务端返回的一页数据及其分页信息 */
export type Page<T> = Omit<StoredIndex, 'rowKeys'> & {
  /** 按服务端顺序返回的实体，须满足 `matches` 且页内主键不重复 */
  items: T[]
}

interface ViewOptions<T> {
  /**
   * 当前表下的视图标识。使用非空数组，例如 `['directory']` 或 `['list', { group, today }]`
   * 包含筛选、排序等影响结果的参数，不含页码。参数须可用 JSON 序列化，注册后不要原地修改
   */
  key: ViewKey
  /**
   * 仅当分页 version 与实体 revision 共享同一递增序列时开启，使用服务端版本判断迁移是否生效
   * @default false
   */
  sharedRevision?: boolean
  /**
   * 判断实体是否属于整个视图，而非是否在当前页。应为与服务端筛选条件一致的纯函数
   * 分页校验、已确认变更和乐观更新都用它判断成员归属
   */
  matches: (row: T) => boolean
  /**
   * 需要在本地即时重排时提供。排序规则应与服务端一致，排序字段相同时用主键保证顺序稳定
   * 比较同一实体的修改前后版本时，非零表示排序依据发生了变化，确认后会重查视图
   * @default 保留服务端分页顺序，已有成员原位更新，新迁入成员暂时追加到末尾
   * @returns 负数表示 a 在前，正数表示 b 在前，0 表示排序等价
   */
  compare?: (a: T, b: T) => number
  /**
   * 请求当前视图的一页数据。失败时抛出错误，不要用空页代替失败
   * @param page 从 1 开始的页码，后续页码取自上一页的 `next`
   * @param signal 查询的取消信号，须传给底层请求
   */
  fetch: (page: number, signal: AbortSignal) => Promise<Page<T>>
}
