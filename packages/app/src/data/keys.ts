import { hashKey } from '@tanstack/react-query'

/** 类型固定在第二段，表名和主键即使叫 row 或 view 也不会跨类型冲突 */
const keyPrefixes = {
  rows: (name: string) => [name, 'row'] as const,
  views: (name: string) => [name, 'view'] as const,
}

export const queryKeys = {
  /** 按 [name] 失效该资源的全部查询，按 [name, 'view'] 只失效分页视图 */
  views: keyPrefixes.views,
  view(name: string, key: ViewKey) {
    assertNonEmptyKey(key)
    return [...keyPrefixes.views(name), ...key] as const
  },
}

export const storageKeys = {
  /** 集合、写队列、分页索引和磁盘共用同一个行键，不按主键数组的引用判断相等 */
  row(name: string, primaryKey: PrimaryKey) {
    assertNonEmptyKey(primaryKey)
    for (const part of primaryKey) {
      if (typeof part === 'string' && part.length > 0) continue
      if (Number.isFinite(part)) continue
      throw new Error('Primary key parts must be non-empty strings or finite numbers')
    }
    return hashKey([...keyPrefixes.rows(name), ...primaryKey])
  },

  /** 直接序列化完整查询键，普通对象的字段顺序不影响备份定位 */
  view: hashKey,

  /** 只清理指定表的行和视图，包括本次尚未加载的记录 */
  resourceRanges: (name: string) => [keyPrefixes.rows(name), keyPrefixes.views(name)].map(createKeyRange),
}

function assertNonEmptyKey(key: readonly unknown[]) {
  if (!Array.isArray(key) || !key.length) throw new Error('Expected a non-empty key array')
}

function createKeyRange(prefix: readonly string[]) {
  // 前缀后的逗号排在右括号之前，所以无论参数有几段，完整键都在 [start, end) 内
  const end = hashKey(prefix)
  const start = `${end.slice(0, -1)},`
  return { start, end }
}

type KeyPart = string | number

/** 按固定顺序组成主键，单字段也用数组，如 `[task.id]` 或 `[task.id, tag.id]` */
export type PrimaryKey = readonly [KeyPart, ...KeyPart[]]

/** 视图名称和影响查询结果的参数，不含页码，例如 `['list', { group, today }]` */
export type ViewKey = readonly [unknown, ...unknown[]]
