import { useSignals } from '@preact/signals-react/runtime'
import { useIsFetching } from '@tanstack/react-query'
import { Button, Checkbox } from 'comps'
import { ChevronRight, SlidersHorizontal } from 'lucide-react'
import { memo, useEffect, useState } from 'react'
import { isTask, type Task } from './model'
import { useTasks } from './useTasks'
import { useWorkspace } from './workspace'

const phases = { queued: '排队', sending: '提交', checking: '仅 ID · 校验中', checkFailed: '校验失败' }

function describe(task?: Task) {
  if (!task) return '暂无记录'
  return `${task.title} · ${task.due} · ${
    task.done
      ? '已完成'
      : '未完成'
  } · ${task.tagIds.join(' / ') || '无标签'} · ${
    task.meetingId
      ? '已关联'
      : '未关联'
  }`
}

export const Inspector = memo(() => {
  useSignals()
  const { transport, session, tasks, views, push } = useWorkspace()
  const { slow, offline, idOnly, failWrite, failCheck, failGroup, events } = transport
  const fetching = useIsFetching()
  const [open, setOpen] = useState(false)
  const { active: item } = useTasks()
  const id = item?.data.id
  const revision = transport.diskRevision.value
  const [disk, setDisk] = useState<Task>()

  useEffect(() => {
    if (!open || !id) return
    let disposed = false
    void session.inspect(tasks.storageKey([id])).then((value) => {
      if (!disposed) {
        setDisk(
          isTask(value)
            ? value
            : undefined,
        )
      }
    }).catch(() => {
      if (!disposed) setDisk(undefined)
    })
    return () => {
      disposed = true
    }
  }, [id, revision, open, session, tasks])

  const stored = disk?.id === id
    ? disk
    : undefined
  const controls = [
    { label: '慢请求 2.6 s', state: slow },
    { label: 'PATCH 只返回 ID', state: idOnly },
    { label: '下次写入 503', state: failWrite },
    { label: '下次 ID 校验失败', state: failCheck },
  ]

  return (
    <details
      className="group border-border bg-background mb-4 rounded-2xl border"
      onToggle={ (event) => setOpen(event.currentTarget.open) }
    >
      <summary className="hover:bg-background3 flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-2 rounded-2xl px-4 py-2 text-sm font-medium">
        <SlidersHorizontal size={ 16 } aria-hidden="true" /> 数据调试台
        <ChevronRight size={ 15 } className="group-open:rotate-90" aria-hidden="true" />
        <output className="text-text2 ml-auto text-xs font-normal">
          { offline.value
            ? '模拟断网 · 刷新后保留'
            : fetching
            ? `${fetching} 个查询中`
            : '模拟服务在线' }
          { failWrite.value && ' · 下次写入 503' }
          { idOnly.value && ' · 仅 ID' }
        </output>
      </summary>
      { open && (
        <div className="border-border border-t p-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            { controls.map(({ label, state }) => (
              <Checkbox
                key={ label }
                label={ label }
                aria-label={ label }
                labelClassName="min-h-11 sm:min-h-8"
                checked={ state.value }
                onChange={ (checked) => {
                  state.value = checked
                } }
              />
            )) }
          </div>
          <div className="[&_button]:border-border2 mt-2 flex flex-wrap gap-2 [&_button]:min-h-11 sm:[&_button]:min-h-9">
            <Button type="button" size="sm" disabled={ !id } onClick={ () => id && void push(id) }>模拟乱序推送</Button>
            <Button
              type="button"
              size="sm"
              onClick={ () => {
                failGroup.value = 'today'
                void session.client.refetchQueries({ queryKey: views.today.queryOptions.queryKey })
              } }
            >
              仅今天列表 503
            </Button>
            <Button type="button" size="sm" onClick={ () => void session.client.refetchQueries({ type: 'active' }) }>后台重读</Button>
            <Button
              type="button"
              size="sm"
              onClick={ () => {
                transport.setOffline(!offline.peek())
                if (!offline.peek()) void session.client.refetchQueries({ type: 'active' })
              } }
            >
              { offline.value
                ? '恢复网络并校验'
                : '模拟断网' }
            </Button>
            <Button type="button" size="sm" onClick={ () => window.location.reload() }>重载页面</Button>
          </div>
          <p className="text-text2 mt-3 text-xs leading-5">试试慢请求下连续保存两个标题。乱序推送只触发一次详情重读，断网后重载可检查首屏备份。</p>
          <div className="mt-4 grid min-w-0 gap-4 text-xs leading-5 lg:grid-cols-[1.35fr_1fr]">
            <div className="min-w-0">
              <h3 className="mb-1 font-semibold">
                任务 #{ id ?? '–' } · { item?.pending.map((op) => `#${op.sequence} ${phases[op.phase]}`).join(' → ') || '无待确认操作' }
              </h3>
              <dl>
                { ([['界面', item?.data], ['已确认', item?.confirmed], ['磁盘', stored]] as const).map(([label, row]) => (
                  <div key={ label } className="border-border grid grid-cols-[6rem_1fr] gap-1 border-t py-1.5">
                    <dt className="text-text2">{ label }</dt>
                    <dd className="min-w-0 wrap-anywhere">{ describe(row) }</dd>
                  </div>
                )) }
              </dl>
            </div>
            <div className="bg-background2 min-w-0 rounded-xl p-3">
              <h3 className="mb-1 font-semibold">请求与写盘 · 最新在前</h3>
              <ol aria-label="请求与写盘日志" className="max-h-28 overflow-auto font-mono wrap-anywhere">
                { events.value.map((event) => (
                  <li key={ event.id }>
                    <span className="text-text2">{ event.time }</span> { event.message }
                  </li>
                )) }
              </ol>
            </div>
          </div>
        </div>
      ) }
    </details>
  )
})
Inspector.displayName = 'Inspector'
