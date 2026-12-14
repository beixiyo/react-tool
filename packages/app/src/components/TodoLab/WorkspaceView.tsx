import { useSignals } from '@preact/signals-react/runtime'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Button, Card, CloseBtn } from 'comps'
import { ListChecks } from 'lucide-react'
import { memo } from 'react'
import { Inspector } from './Inspector'
import { TaskDetail } from './TaskDetail'
import { TaskList } from './TaskList'
import { useWorkspace } from './workspace'

const panelProps = { bordered: true, padding: 'none', shadow: 'none', hoverEffect: false, className: 'min-w-0 rounded-2xl' } as const
const fieldNames = { title: '标题', done: '状态', tag: '标签', due: '日期', meeting: '会议关联' }

export const Workspace = memo(() => {
  useSignals()
  const { today, directory, failures, save, dismiss } = useWorkspace()
  const catalog = useInfiniteQuery(directory.queryOptions)
  return (
    <main className="text-text mx-auto min-h-dvh w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-9">
      <header className="mb-5 flex flex-wrap items-center gap-3">
        <span className="bg-brand/10 text-brand grid size-11 place-items-center rounded-2xl">
          <ListChecks size={ 25 } />
        </span>
        <div>
          <p className="text-text2 mb-0.5 text-xs font-medium tracking-wide">Todo Lab / 个人工作区</p>
          <h1 className="text-2xl font-semibold tracking-tight">我的任务</h1>
        </div>
        <time className="text-text2 ml-auto text-sm tabular-nums" dateTime={ today }>{ today.split('-').join(' / ') }</time>
      </header>
      <Inspector />
      { catalog.isError && (
        <div role="alert" className="bg-warningBg mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-sm">
          会议与标签目录校验失败
          <Button type="button" size="sm" onClick={ () => void catalog.refetch() }>重试目录</Button>
        </div>
      ) }
      { Object.entries(failures.value).map(([field, { id, change }]) => (
        <div key={ field } role="alert" className="bg-dangerBg mb-3 flex flex-wrap items-center gap-2 rounded-xl p-3 text-sm">
          <span className="mr-auto">#{ id } { fieldNames[change.kind] }保存失败，已撤销本次预测。</span>
          <Button
            type="button"
            size="sm"
            onClick={ () =>
              void save(id, change) }
          >
            重试保存
          </Button>
          <CloseBtn
            mode="static"
            size="lg"
            aria-label={ `关闭 #${id} 错误提示` }
            onClick={ () =>
              dismiss(field) }
          />
        </div>
      )) }
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card { ...panelProps } bodyClassName="divide-y divide-border">
          <TaskList group="today" />
          <TaskList group="upcoming" />
          <TaskList group="done" />
        </Card>
        <div className="grid min-w-0 gap-4">
          <Card { ...panelProps }>
            <TaskDetail />
          </Card>
          <Card { ...panelProps }>
            <TaskList group="meeting" />
          </Card>
        </div>
      </div>
    </main>
  )
})
Workspace.displayName = 'Workspace'
