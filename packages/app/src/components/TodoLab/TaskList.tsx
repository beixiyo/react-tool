import { useSignals } from '@preact/signals-react/runtime'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Button } from 'comps'
import { ArrowDown, CalendarDays, CheckCheck, RefreshCw, Sun, Video } from 'lucide-react'
import { memo } from 'react'
import { cn } from 'utils'
import { type Group, groupLabels } from './model'
import { StatusTags } from './StatusTags'
import { TaskRow } from './TaskRow'
import { useDirectory, useTasks } from './useTasks'
import { useWorkspace } from './workspace'

const icons = { today: Sun, upcoming: CalendarDays, done: CheckCheck, meeting: Video }
const colors = { today: 'text-systemOrange', upcoming: 'text-brand', done: 'text-success', meeting: 'text-systemBlue' }

export const TaskList = memo(({ group }: { group: Group }) => {
  useSignals()
  const { views } = useWorkspace()
  const view = views[group]
  const result = useInfiniteQuery(view.queryOptions)
  const { rows, active } = useTasks()
  const { meetingTitle } = useDirectory()
  const { items, total } = view.buildListResult(result.data?.pages ?? [], rows)
  const Icon = icons[group]
  const title = groupLabels[group]
  const activeKey = active?.key

  return (
    <section aria-label={ title } className="min-w-0 px-2 py-3 sm:px-4">
      <header className="flex items-center gap-2 px-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <Icon size={ 18 } aria-hidden="true" className={ colors[group] } />
          <h2 className="text-[0.95rem] font-semibold">{ title }</h2>
          <span className="bg-background3 text-text2 rounded-md px-1.5 py-0.5 text-xs tabular-nums">{ total ?? '–' }</span>
          { group === 'meeting' && <span className="text-text2 text-xs">{ meetingTitle }</span> }
          <StatusTags page={ result } className="sm:ml-auto" />
        </div>
        <Button
          type="button"
          variant="ghost"
          iconOnly
          size="sm"
          aria-label={ `刷新${title}` }
          className="size-11 shrink-0 sm:size-9"
          disabled={ result.isFetching }
          onClick={ () => void result.refetch() }
        >
          <RefreshCw aria-hidden="true" size={ 15 } className={ cn(result.isFetching && 'motion-safe:animate-spin') } />
        </Button>
      </header>
      { !items.length && result.isSuccess && <p className="text-text2 p-3 text-sm">暂无任务</p> }
      <ul className="mt-1 space-y-0.5">
        { items.map((row) => <TaskRow key={ row.key } row={ row } active={ row.key === activeKey } />) }
      </ul>
      { result.isError && (
        <div role="alert" className="text-danger flex flex-wrap items-center justify-between gap-2 p-2 text-xs">
          { result.data
            ? '校验失败，保留现有数据'
            : '暂时无法加载' }
          <Button
            size="sm"
            type="button"
            onClick={ () =>
              void (result.isFetchNextPageError
                ? result.fetchNextPage()
                : result.refetch()) }
          >
            重试{ title }
          </Button>
        </div>
      ) }
      { result.hasNextPage && !result.isFetchNextPageError && (
        <Button
          variant="ghost"
          type="button"
          block
          size="sm"
          leftIcon={ <ArrowDown size={ 13 } /> }
          aria-label={ `加载更多${title}` }
          disabled={ result.isFetching }
          onClick={ () => void result.fetchNextPage() }
          className="text-text2 mt-1 min-h-11 text-xs font-normal sm:min-h-8"
        >
          { result.isFetchingNextPage
            ? '正在加载'
            : '加载更多' } · { items.length } / { total }
        </Button>
      ) }
    </section>
  )
})
TaskList.displayName = 'TaskList'
