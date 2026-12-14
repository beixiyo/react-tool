import type { PageIndex, Row } from '@/data'
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import { memo } from 'react'
import { cn } from 'utils'
import type { Task } from './model'

const tags = {
  disk: ['磁盘缓存', 'toning-blue'],
  latest: ['最新数据', 'toning-green'],
  optimistic: ['乐观更新', 'toning-orange'],
  draft: ['未提交草稿', 'toning-purple'],
  pending: ['待确认', 'toning-orange'],
  page: ['最新分页', 'toning-green'],
  cached: ['上次分页', 'toning-slate'],
  loading: ['正在请求', 'toning-orange'],
  more: ['加载下一页', 'toning-orange'],
  checking: ['正在校验', 'toning-orange'],
  paused: ['离线等待', 'toning-orange'],
  failed: ['请求失败', 'toning-red'],
  moreFailed: ['加载失败', 'toning-red'],
  checkFailed: ['校验失败', 'toning-red'],
} as const

/** 分页请求与共享行的确认来源独立。另一份列表可以先校验同一行 */
function pageTags(result: PageResult) {
  const states: Status[] = []
  const first = result.data?.pages[0]
  if (first) {
    states.push(
      first.fromDisk
        ? 'disk'
        : result.isRefetchError
        ? 'cached'
        : 'page',
    )
  }
  if (result.isPaused) states.push('paused')
  else if (result.isFetchingNextPage) states.push('more')
  else if (result.isFetching) {
    states.push(
      first
        ? 'checking'
        : 'loading',
    )
  }
  else if (result.isFetchNextPageError) states.push('moreFailed')
  else if (result.isError) {
    states.push(
      first
        ? 'checkFailed'
        : 'failed',
    )
  }
  return states
}

function taskTags(row: Row<Task>) {
  const states: Status[] = [
    row.isOptimistic
      ? 'optimistic'
      : row.fromDisk
      ? 'disk'
      : 'latest',
  ]
  const phase = row.pending[0]?.phase
  if (phase === 'checkFailed') states.push('checkFailed')
  else if (phase === 'checking') states.push('checking')
  else if (phase && !row.isOptimistic) states.push('pending')
  return states
}

export const StatusTags = memo((props: StatusTagsProps) => {
  const states = 'page' in props
    ? pageTags(props.page)
    : 'row' in props
    ? taskTags(props.row)
    : ['draft'] as const
  return (
    <span className={ cn('inline-flex flex-wrap items-center gap-1', props.className) }>
      { states.map((state) => {
        const [label, tone] = tags[state]
        return <span key={ state } className={ cn('text-text rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', tone) }>{ label }</span>
      }) }
    </span>
  )
})
StatusTags.displayName = 'StatusTags'

type Status = keyof typeof tags
type PageResult = UseInfiniteQueryResult<InfiniteData<PageIndex>>
type StatusTagsProps =
  & { className?: string }
  & (
    | { row: Row<Task> }
    | { page: PageResult }
    | { draft: true }
  )
