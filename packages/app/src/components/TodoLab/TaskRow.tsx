import type { Row } from '@/data'
import { Button, Checkbox } from 'comps'
import { Video } from 'lucide-react'
import { memo } from 'react'
import { cn } from 'utils'
import type { Task } from './model'
import { StatusTags } from './StatusTags'
import { useDirectory } from './useTasks'
import { useWorkspace } from './workspace'

export const TaskRow = memo(({ row, active }: { row: Row<Task>; active: boolean }) => {
  const { save, selected, today, tomorrow } = useWorkspace()
  const { tags, meetingTitle } = useDirectory()
  const { data: task } = row
  const date = task.due === today
    ? '今天'
    : task.due === tomorrow
    ? '明天'
    : task.due.slice(5).replace('-', '/')

  function select() {
    selected.value = task.id
    const detail = document.getElementById('task-detail')
    if (!detail) return
    const bounds = detail.getBoundingClientRect()
    if (bounds.top < 0 || bounds.top > window.innerHeight - 160) detail.scrollIntoView({ block: 'start' })
    detail.focus({ preventScroll: true })
  }

  return (
    <li
      className={ cn(
        'flex min-w-0 items-center rounded-xl transition-colors',
        active
          ? 'bg-brand/8'
          : 'hover:bg-background2',
      ) }
    >
      <Checkbox
        aria-label={ `${
          task.done
            ? '重新打开'
            : '完成'
        }：${task.title}` }
        checked={ task.done }
        borderWidth={ 1.5 }
        borderColor="rgb(var(--text3))"
        checkedBackgroundColor="rgb(var(--success))"
        onChange={ (checked) => void save(task.id, { kind: 'done', value: checked }) }
        className="relative mx-3.5 shrink-0 after:absolute after:-inset-3"
        style={ { borderRadius: '50%' } }
      />
      <Button
        variant="ghost"
        overflowTooltip={ false }
        type="button"
        aria-pressed={ active }
        aria-controls="task-detail"
        onClick={ select }
        className="focus-visible:ring-brand h-auto min-h-14 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl py-2 pr-3 pl-0 text-left font-normal focus-visible:ring-2"
      >
        <span className="min-w-28 flex-1">
          <span className={ cn('block text-sm font-medium wrap-anywhere', task.done && 'text-text3 line-through') }>{ task.title }</span>
          <span className="text-text2 mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-text3 font-mono">#{ task.id }</span>
            { task.meetingId && <Video size={ 13 } aria-label={ meetingTitle ?? '关联会议' } /> }
            { tags.filter((tag) => task.tagIds.includes(tag.id)).map((tag) => <span key={ tag.id }>{ tag.title }</span>) }
            <StatusTags row={ row } />
          </span>
        </span>
        <time
          dateTime={ task.due }
          className={ cn(
            'text-xs tabular-nums',
            task.due < today && !task.done
              ? 'text-danger'
              : 'text-text2',
          ) }
        >
          { date }
        </time>
      </Button>
    </li>
  )
})
TaskRow.displayName = 'TaskRow'
