import { useSignals } from '@preact/signals-react/runtime'
import { Button, DatePicker, Input } from 'comps'
import { CalendarDays, Check, Link2, Link2Off, Tag } from 'lucide-react'
import { memo } from 'react'
import { cn } from 'utils'
import { calendarDay, pickerDate } from './model'
import { StatusTags } from './StatusTags'
import { useDirectory, useTasks } from './useTasks'
import { useWorkspace } from './workspace'

export const TaskDetail = memo(() => {
  useSignals()
  const { save, drafts, draft, today, tomorrow, tasks } = useWorkspace()
  const { tags, meetingTitle } = useDirectory()
  const { active: item } = useTasks()
  if (!item) return <p className="text-text2 p-6 text-sm">选择任务查看详情</p>
  const { data: task, confirmed, pending } = item
  const { id } = task
  const edited = drafts.value[id]
  const title = edited?.text ?? confirmed.title
  const blocked = pending.some((op) => op.phase === 'checkFailed')
  const linked = !!task.meetingId
  const setDate = (date: string) => {
    if (date && date !== task.due) void save(id, { kind: 'due', value: date })
  }

  return (
    <section id="task-detail" aria-label="任务详情" tabIndex={ -1 } className="min-w-0 scroll-mt-4 rounded-2xl p-4 focus:outline-none sm:p-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">
          任务详情 <span className="text-text3 ml-1 font-mono text-sm font-normal">#{ id }</span>
        </h2>
        <output className="text-text2 flex flex-wrap items-center gap-2 text-xs">
          <StatusTags row={ item } />
          { pending.length > 0 && `${pending.length} 项待确认` }
        </output>
      </header>
      { blocked && (
        <div role="alert" className="bg-warningBg text-text2 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-xs">
          写入已受理，读取失败
          <Button size="sm" type="button" onClick={ () => tasks.retryCheck([id]) }>只重试校验</Button>
        </div>
      ) }
      <form
        aria-label="修改任务标题"
        onSubmit={ (event) => {
          event.preventDefault()
          if (edited && title.trim()) void save(id, { kind: 'title', value: title })
        } }
      >
        <div className="flex items-center gap-2">
          <label htmlFor="task-title" className="text-sm font-medium">标题</label>
          { edited && !edited.sending && <StatusTags draft /> }
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Input
            id="task-title"
            name="title"
            rounded="xl"
            wrapperClassName="min-w-0 flex-1"
            containerClassName="min-h-11 border-border3"
            focusContainerClass="ring-2 ring-brand"
            value={ title }
            onChange={ (value) => draft(id, value) }
            required
            maxLength={ 100 }
            pattern=".*\S.*"
            title="请输入非空标题"
          />
          <Button type="submit" variant="primary" disabled={ !edited || edited.sending } className="min-h-11">保存</Button>
        </div>
        { edited && (
          <div className="text-text2 mt-1 flex items-center justify-between gap-2 text-xs">
            <span className="min-w-0 wrap-anywhere">已确认：{ confirmed.title }</span>
            { !edited.sending && <Button variant="link" className="min-h-9 shrink-0" size="sm" type="button" onClick={ () => draft(id) }>放弃草稿</Button> }
          </div>
        ) }
      </form>
      <div className="mt-5">
        <label htmlFor="task-date" className="flex items-center gap-2 text-sm font-medium">
          <CalendarDays size={ 15 } /> 截止日期
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <DatePicker
            key={ id }
            name="due"
            format="yyyy-MM-dd"
            value={ pickerDate(task.due) }
            showClear={ false }
            closeOnSelect
            className="min-w-36 flex-1"
            onChange={ (day) => day && setDate(calendarDay(0, day)) }
            renderTrigger={ ({ isOpen, displayValue }) => (
              <Button
                type="button"
                id="task-date"
                aria-haspopup="dialog"
                aria-expanded={ isOpen }
                className="min-h-11"
                block
                bordered
              >
                { displayValue }
              </Button>
            ) }
          />
          <Button type="button" size="sm" bordered className="min-h-11" onClick={ () => setDate(today) }>今天</Button>
          <Button type="button" size="sm" bordered className="min-h-11" onClick={ () => setDate(tomorrow) }>明天</Button>
        </div>
      </div>
      <fieldset className="mt-5">
        <legend className="flex items-center gap-2 text-sm font-medium">
          <Tag size={ 15 } /> 标签
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          { tags.map((tag) => {
            const active = task.tagIds.includes(tag.id)
            return (
              <Button
                type="button"
                key={ tag.id }
                size="sm"
                rounded="full"
                bordered
                leftIcon={ active && <Check size={ 14 } /> }
                aria-pressed={ active }
                onClick={ () => void save(id, { kind: 'tag', tagId: tag.id, value: !active }) }
                className={ cn('min-h-11 sm:min-h-9', active && 'border-brand/40 bg-brand/8') }
              >
                { tag.title }
              </Button>
            )
          }) }
        </div>
      </fieldset>
      <div className="border-border mt-5 flex flex-wrap items-center justify-between gap-1 border-t pt-3 text-sm">
        <span className="text-text2 flex items-center gap-2">
          { linked
            ? <Link2 size={ 16 } />
            : <Link2Off size={ 16 } /> }
          { linked
            ? item.meetingTitle ?? '读取会议…'
            : '未关联会议' }
        </span>
        <Button type="button" variant="ghost" disabled={ !meetingTitle } onClick={ () => void save(id, { kind: 'meeting', value: !linked }) }>
          { linked
            ? '解除关联'
            : '关联周会' }
        </Button>
      </div>
      <Button
        className="mt-3 min-h-11"
        block
        bordered
        type="button"
        leftIcon={ <Check size={ 16 } /> }
        onClick={ () => void save(id, { kind: 'done', value: !task.done }) }
      >
        { task.done
          ? '重新打开任务'
          : '标记为已完成' }
      </Button>
    </section>
  )
})
TaskDetail.displayName = 'TaskDetail'
