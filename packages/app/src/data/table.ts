import { createCollection, localOnlyCollectionOptions } from '@tanstack/db'
import { type PrimaryKey, queryKeys, storageKeys } from './keys'
import type { DataSession } from './session'
import type { SnapshotWrite } from './storage'

/** 定义共享表。同一行的所有命令共用写队列，不同主键可以并行提交 */
export function defineTable<T extends object>(session: DataSession, tableOptions: TableOptions<T>) {
  const { name, getPrimaryKey, validate, revision } = tableOptions
  const { signal } = session
  const collection = createCollection(localOnlyCollectionOptions<Row<T>, string>({ getKey: (row) => row.key }))

  const operQueues = new Map<string, Operation<T>[]>()
  const confirmedChangeObservers = new Set<ConfirmedChangeObserver<T>>()

  /** 实体表内最近接受的数据或写入结束时记录的序号 */
  const lastAccepted = new Map<string, number>()
  /** 实体表内部维护的递增序号 */
  let clock = 0
  let operationSequence = 0

  session.onDispose(async () => {
    confirmedChangeObservers.clear()
    operQueues.clear()
    lastAccepted.clear()
    await collection.cleanup({ dependents: true })
  })

  const storageKey = (primaryKey: PrimaryKey) => storageKeys.row(name, primaryKey)
  const getRowKey = (data: T) => storageKey(getPrimaryKey(data))
  const get = (primaryKey: PrimaryKey) => collection.get(storageKey(primaryKey))
  const confirmedByKey = (key: string) => collection.get(key)?.confirmed

  function parse(raw: unknown, expectedKey?: string) {
    if (!validate(raw) || (expectedKey !== undefined && getRowKey(raw) !== expectedKey)) {
      throw new Error(`Invalid ${name} row`)
    }
    return raw
  }

  /** 从确认值开始重放仍在队列中的预测。没有提供预测的操作只影响待处理状态 */
  function applyOptimisticUpdates(confirmed: T, operations: readonly Operation<T>[]) {
    let data = confirmed
    let isOptimistic = false
    for (const { applyOptimistic } of operations) {
      if (!applyOptimistic) continue
      data = applyOptimistic(data)
      isOptimistic = true
    }
    return { data, isOptimistic }
  }

  /**
   * 用确认值和当前队列重建响应式集合中的一行，不通知确认值变更的观察者，也不写盘
   * @param key 表内的稳定行键，不是某个业务字段的值
   * @param confirmed 已确认值。仅操作状态变化时沿用当前行的确认值
   * @param fromDisk 已确认值是否来自磁盘。省略时沿用当前行的标记，新行默认为 false
   */
  function rebuildRow(key: string, confirmed = confirmedByKey(key)!, fromDisk = collection.get(key)?.fromDisk ?? false) {
    const operations = operQueues.get(key) ?? []
    const { data, isOptimistic } = applyOptimisticUpdates(confirmed, operations)
    const pending = operations.map(({ sequence, label, phase }) => ({ sequence, label, phase }))
    const row = { key, confirmed, data, pending, fromDisk, isOptimistic }

    if (collection.has(key)) {
      collection.update(key, (draft) => {
        Object.assign(draft, row)
      })
    }
    else collection.insert(row)
  }

  function merge(key: string, current: T, incoming: T, source: RowSource) {
    if (revision && revision(incoming) < revision(current)) return current
    if (tableOptions.merge) return parse(tableOptions.merge(current, incoming, source), key)
    if (revision && revision(incoming) === revision(current)) return current
    return incoming
  }

  /** 请求发出前取一次接收函数，返回时逐条校验。同页其他行不受某一行的写入影响 */
  function beginRead() {
    const started = ++clock
    return (rows: readonly unknown[], page?: PageWrite) => applyConfirmedBatch(rows, 'queryResult', started, page)
  }

  /** 服务端事件有可靠行版本时按版本合并，否则只让本表的视图查询失效，不采用消息内容 */
  function handleServerEvent(rows: readonly unknown[]) {
    if (!revision) {
      signal.throwIfAborted()
      void session.client.invalidateQueries({ queryKey: queryKeys.views(name) })
      return
    }
    applyConfirmedBatch(rows, 'serverEvent', ++clock)
  }

  /** 按当前接收时点合并已确认的行。异步查询请在发请求前调用 beginRead，保留读取起点 */
  function applyConfirmedRows(rows: readonly unknown[], source: Exclude<RowSource, 'serverEvent'>) {
    applyConfirmedBatch(rows, source, ++clock)
  }

  /**
   * 批量接收并应用外部实体数据，更新已确认值
   *
   * - 整批校验通过后，逐条过滤过期数据并合并
   * - 已有行的确认值发生变化时通知相关视图，并通过 rebuildRow 更新展示值
   * - 非磁盘来源的实体与分页变更统一排队写入持久化存储
   *
   * @param rows 待校验的原始实体数据
   * @param source 数据来源，决定过期判断、变更通知和持久化策略
   * @param started 本次读取或接收数据时分配的内部序号，用于判断请求是否过期
   * @param page 可选的来源视图标识及分页快照合并规则
   */
  function applyConfirmedBatch(rows: readonly unknown[], source: RowSource, started: number, page?: PageWrite) {
    signal.throwIfAborted()
    // 整页通过校验和合并再发布，避免第 N 条非法时前 N-1 条已经进入读模型
    const changes = rows.map((row) => {
      const incoming = parse(row)
      const key = getRowKey(incoming)

      const before = confirmedByKey(key)
      /** 若业务方无修订号，则在前端判断 */
      const stale = !revision && (
        // 磁盘缓存不能覆盖已有的确认值
        (source === 'diskCache' && before !== undefined)
        // 普通查询不能覆盖正在修改或者已更新的数据
        || (source === 'queryResult' && (operQueues.has(key) || (lastAccepted.get(key) ?? 0) > started))
      )
      const after = before && !stale
        ? merge(key, before, incoming, source)
        : incoming

      const shouldClearDiskFlag =
        // 服务端可能返回相同版本的数据，或者返回更旧版本的数据，被 merge 拒绝，所以不能以这个为条件判断
        before === after
        // 不能拿磁盘缓存自己证明自己是最新数据
        && source !== 'diskCache'
        // 当前实体仍然带有磁盘缓存标记
        && collection.get(key)?.fromDisk
        // 无版本号则信任前面过期检查的响应；有版本号则必须是相同的版本，防止旧响应被误认为校验成功
        && (!revision || revision(incoming) === revision(after))

      return { key, before, after, shouldClearDiskFlag, stale }
    })

    if (new Set(changes.map((change) => change.key)).size !== changes.length) throw new Error('Duplicate row keys')

    const writes: SnapshotWrite[] = []
    for (const { key, before, after, shouldClearDiskFlag, stale } of changes) {
      if (stale) {
        session.report({ type: 'stale', key })
        continue
      }

      if (!revision && source !== 'diskCache') lastAccepted.set(key, started)

      if (before !== after) {
        if (before && source !== 'diskCache') {
          for (const notify of confirmedChangeObservers) {
            const change = notify(before, after, page?.viewKey)
            if (change) writes.push(change)
          }
        }
        rebuildRow(key, after, source === 'diskCache')
      }
      else if (shouldClearDiskFlag) rebuildRow(key, after, false)
      else if (source === 'serverEvent' || source === 'writeConfirmation') {
        // 同版或更旧的回执不改确认值，但仍需撤下已经出队的操作及其预测
        if (source === 'writeConfirmation') rebuildRow(key, after)
        session.report({ type: 'stale', key })
        continue
      }

      if (source !== 'diskCache') {
        writes.push({
          key,
          merge: (current) =>
            validate(current) && getRowKey(current) === key
              ? merge(key, current, after, 'diskCache')
              : after,
        })
      }
    }

    if (page?.merge) writes.push({ key: page.viewKey, merge: page.merge })
    session.persist(writes)
  }

  /** 无版本推送只提供主键。等这行的写入完成，再按详情接口重读 */
  async function refresh(primaryKey: PrimaryKey, read: (signal: AbortSignal) => Promise<T>) {
    const key = storageKey(primaryKey)
    while (operQueues.has(key)) {
      const queue = operQueues.get(key)!
      await queue[queue.length - 1].settled
    }
    signal.throwIfAborted()
    const accept = beginRead()
    accept([parse(await read(signal), key)])
  }

  /** 已受理的写不能因校验 GET 失败而被重复发送。阻塞本行，其他行可以继续 */
  async function confirm(key: string, op: Operation<T>, response: WriteResponse<T>) {
    if (response.type === 'confirmed') return parse(response.data, key)
    for (;;) {
      signal.throwIfAborted()
      op.phase = 'checking'
      rebuildRow(key)

      try {
        return parse(await response.read(signal), key)
      }
      catch {
        signal.throwIfAborted()
        await new Promise<void>((resolve, reject) => {
          const cancel = () => reject(signal.reason)
          signal.addEventListener('abort', cancel, { once: true })

          op.retry = () => {
            signal.removeEventListener('abort', cancel)
            op.retry = undefined
            resolve()
          }
          op.phase = 'checkFailed'
          rebuildRow(key)
        })
      }
    }
  }

  function command<Input>(options: Command<T, Input>) {
    return async (input: Input) => {
      signal.throwIfAborted()
      const key = storageKey(options.getPrimaryKey(input))
      const base = confirmedByKey(key)
      if (!base) throw new Error(`Missing ${name} row`)

      const queue = operQueues.get(key) ?? []
      const previous = queue[queue.length - 1]
      const { optimistic } = options
      // 首次重建行就可能触发订阅者同步提交下一笔，它必须能等到本次操作真正结束
      const { promise: settled, resolve: settle } = Promise.withResolvers<void>()

      const op: Operation<T> = {
        sequence: ++operationSequence,
        label: options.label,
        phase: 'queued',
        applyOptimistic: optimistic
          ? (row) => optimistic(row, input)
          : undefined,
        settled,
      }

      function dequeue() {
        // 预测在入队时就可能抛错，此时本操作不一定是队首
        const index = queue.indexOf(op)
        if (index < 0) return
        queue.splice(index, 1)
        if (!queue.length) operQueues.delete(key)
      }

      queue.push(op)
      operQueues.set(key, queue)
      try {
        rebuildRow(key, base)
        await previous?.settled
        signal.throwIfAborted()

        op.phase = 'sending'
        rebuildRow(key)
        const response = await options.request(input, signal)
        signal.throwIfAborted()
        const next = await confirm(key, op, response)

        // 先出队，让新确认值和剩余预测在同一次行更新中生效
        dequeue()
        applyConfirmedRows([next], 'writeConfirmation')
      }
      catch (error) {
        dequeue()
        if (!signal.aborted) {
          // 写入失败同样结束一个写入区间，跨过该区间的普通读取不能回写
          if (!revision) lastAccepted.set(key, ++clock)
          rebuildRow(key)
        }
        throw error
      }
      finally {
        settle()
      }
    }
  }

  return {
    session,
    name,
    /** 从业务数据提取主键各字段 */
    getPrimaryKey,
    /** 根据整行数据生成稳定的行键，等价于 storageKey(getPrimaryKey(data)) */
    getRowKey,
    revision,
    /** 根据主键生成该行的磁盘键，例如 storageKey([taskId, tagId]) */
    storageKey,
    parse,
    collection,
    /** 按主键读取响应式集合中的行，包含展示值、确认值和待处理状态 */
    get,
    confirmed: (primaryKey: PrimaryKey) => get(primaryKey)?.confirmed,
    beginRead,
    handleServerEvent,
    applyConfirmedRows,
    refresh,
    command,
    /** 仅重试这行待确认的读取，不重新发送修改 */
    retryCheck(primaryKey: PrimaryKey) {
      operQueues.get(storageKey(primaryKey))?.[0]?.retry?.()
    },
    onChange(notify: ConfirmedChangeObserver<T>) {
      confirmedChangeObservers.add(notify)
    },
  }
}

export type Table<T extends object> = ReturnType<typeof defineTable<T>>

/** 按接收或合并行的用途区分来源，而不是按 HTTP 方法区分 */
export type RowSource =
  | /** 普通分页或详情查询 */ 'queryResult'
  | /** 服务端主动通知的变更 */ 'serverEvent'
  | /** 写入返回的完整行，或仅返回 ID 后专门读取的校验结果 */ 'writeConfirmation'
  | /** 从磁盘恢复或与已有备份合并 */ 'diskCache'

/** 写入接口的响应。仅受理时还需通过 read 取得完整行才能确认本次操作 */
export type WriteResponse<T> =
  | { type: 'confirmed'; data: T }
  | { type: 'accepted'; read: (signal: AbortSignal) => Promise<T> }

interface PageWrite {
  viewKey: string
  merge?: SnapshotWrite['merge']
}

type ConfirmedChangeObserver<T> = (before: T, after: T, origin?: string) => SnapshotWrite | undefined

interface TableOptions<T> {
  /** 会话内唯一的表名，也是查询和磁盘键的第一段 */
  name: string
  /** 按固定顺序提取主键。单字段返回 [id]，联合主键返回 [taskId, tagId] 等非空数组 */
  getPrimaryKey: (data: T) => PrimaryKey
  /** 校验从接口或磁盘读到的业务数据 */
  validate: (raw: unknown) => raw is T
  /**
   * 仅在服务端能保证同一行的修订号单调递增时提供。不同行之间不比较
   * @default 按本会话的请求发起顺序和写入边界过滤过期读取
   */
  revision?: (data: T) => number
  /**
   * 纯合并函数，内存与磁盘共用。提供 revision 时旧版本会在合并前被拒绝
   * @default 采用通过校验的新数据；有修订号且同版时保留原值
   */
  merge?: (current: T, incoming: T, source: RowSource) => T
}

interface Command<T, Input> {
  /**
   * 操作名称，供 row.pending 展示，不参与队列调度
   * @default undefined
   */
  label?: string
  /** 从本次操作输入提取目标主键，字段类型和顺序必须与表定义一致 */
  getPrimaryKey: (input: Input) => PrimaryKey
  optimistic?: (current: T, input: Input) => T
  request: (input: Input, signal: AbortSignal) => Promise<WriteResponse<T>>
}

type Phase = 'queued' | 'sending' | 'checking' | 'checkFailed'

interface Operation<T> {
  /** 本表内递增的操作序号，供展示区分不同提交，不决定发送顺序 */
  readonly sequence: number
  label?: string
  phase: Phase
  applyOptimistic?: (current: T) => T
  /** 成功或失败清理完毕后均兑现，供同一行的后续操作和详情重读等待 */
  readonly settled: Promise<void>
  retry?: () => void
}

export interface Row<T> {
  /** 集合、分页索引和存储共用的稳定行键。业务字段请从 data 或 confirmed 读取 */
  key: string
  /** 乐观更新后，实际展示给用户的数据 */
  data: T
  /** 最近一次接受的已确认数据 */
  confirmed: T
  /** 仅指确认层是否仍来自启动备份，不随入队、撤销或写盘改变 */
  fromDisk: boolean
  isOptimistic: boolean
  pending: Pick<Operation<T>, 'sequence' | 'label' | 'phase'>[]
}
