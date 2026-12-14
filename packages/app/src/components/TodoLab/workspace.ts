import { createDataSession, createIndexedStorage, defineTable, defineView } from '@/data'
import { signal } from '@preact/signals-react'
import { BasicIndex, createLiveQueryCollection, eq } from '@tanstack/db'
import { createContext, useContext } from 'react'
import type { Change, Group, Reference, Task } from './model'
import { applyChange, calendarDay, groups, isReference, isTask, taskGroup } from './model'
import { createTransport } from './transport'

export function openWorkspace() {
  const transport = createTransport()
  const session = createDataSession({
    storage: createIndexedStorage('todo-lab-cache'),
    onEvent: transport.onEvent,
    // 保留单次模拟失败的现场，切回页面时不额外发起请求
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
    },
  })

  const today = calendarDay()
  const tomorrow = calendarDay(1)
  const tasks = defineTable<Task>(session, {
    name: 'tasks',
    getPrimaryKey: (task) => [task.id],
    validate: isTask,
  })

  const references = defineTable<Reference>(session, {
    name: 'references',
    getPrimaryKey: (item) => [item.id],
    validate: isReference,
  })
  references.collection.createIndex((row) => row.data.id, { indexType: BasicIndex })

  // 列表、详情和调试台共用同一条增量 JOIN，输入已是叠加预测后的任务
  const joined = createLiveQueryCollection((q) =>
    q.from({ task: tasks.collection })
      .leftJoin({ source: references.collection }, ({ task, source }) => eq(task.data.meetingId, source.data.id))
      .select(({ task, source }) => ({
        key: task.key,
        data: task.data,
        confirmed: task.confirmed,
        pending: task.pending,
        fromDisk: task.fromDisk,
        isOptimistic: task.isOptimistic,
        meetingTitle: source?.data.title,
      }))
  )

  const directory = defineView(references, {
    key: ['directory'],
    matches: () => true,
    fetch: (_, signal) => transport.directory(signal),
  })

  function createGroup(group: Group) {
    return defineView(tasks, {
      key: ['list', { group, today }],
      ...taskGroup(group, today),
      fetch: (page, signal) => transport.list(group, today, page, signal),
    })
  }

  const views = Object.fromEntries(groups.map((group) => [group, createGroup(group)])) as Record<Group, ReturnType<typeof createGroup>>
  const execute = tasks.command<Edit>({
    label: '修改任务',
    getPrimaryKey: (input) => [input.id],
    optimistic: (task, input) => applyChange(task, input.change),
    request: ({ id, change }, signal) => transport.patch(id, change, signal),
  })

  // 编辑代次按任务和字段隔离，旧结果不能清空新输入或提供已过期的重试入口
  const drafts = signal<Record<string, { text: string; sending?: boolean }>>({})
  const failures = signal<Record<string, Edit>>({})
  const lastSent = new Map<string, Edit>()
  const selected = signal<string | undefined>(undefined)
  const draft = (id: string, text?: string) => {
    const next = { ...drafts.peek() }
    if (text === undefined) delete next[id]
    else next[id] = { text }
    drafts.value = next
    dismiss(`${id}:title`)
  }

  function dismiss(field: string) {
    if (!failures.peek()[field]) return
    const next = { ...failures.peek() }
    delete next[field]
    failures.value = next
  }

  async function save(id: string, change: Change) {
    const field = `${id}:${
      change.kind === 'tag'
        ? change.tagId
        : change.kind
    }`
    const edit = { id, change }
    const input = change.kind === 'title'
      ? { text: change.value, sending: true }
      : undefined
    if (input) {
      if (drafts.peek()[id]?.sending) return
      drafts.value = { ...drafts.peek(), [id]: input }
    }
    lastSent.set(field, edit)
    dismiss(field)

    try {
      await execute(edit)
      if (session.signal.aborted || lastSent.get(field) !== edit) return
      if (input && drafts.peek()[id] === input) draft(id)
    }
    catch {
      if (session.signal.aborted || lastSent.get(field) !== edit) return
      if (input) {
        if (drafts.peek()[id] !== input) return
        draft(id, input.text)
      }
      failures.value = { ...failures.peek(), [field]: edit }
    }
    finally {
      if (lastSent.get(field) === edit) lastSent.delete(field)
    }
  }

  async function push(id: string) {
    try {
      await transport.push(id, session.signal)
      if (session.signal.aborted) return
      transport.log(`收到乱序推送 #${id} · 合并为一次详情重读`)
      await tasks.refresh([id], (signal) => transport.detail(id, signal))
    }
    catch {
      if (!session.signal.aborted) transport.log('模拟推送失败')
    }
  }

  const value = {
    today,
    tomorrow,
    tasks,
    references,
    joined,
    directory,
    views,
    transport,
    session,
    selected,
    drafts,
    draft,
    failures,
    dismiss,
    save,
    push,
  }

  return { session, value, startup: [directory, ...Object.values(views)] }
}

export const WorkspaceContext = createContext<Workspace | undefined>(undefined)
export function useWorkspace() {
  const workspace = useContext(WorkspaceContext)
  if (!workspace) throw new Error('Missing Todo workspace')
  return workspace
}

type Workspace = ReturnType<typeof openWorkspace>['value']
interface Edit {
  id: string
  change: Change
}
