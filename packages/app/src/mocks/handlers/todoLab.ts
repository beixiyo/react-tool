import type { Change, Group, Task } from '@/components/TodoLab/model'
import { api, applyChange, calendarDay, groups, isChange, meeting, tags, taskGroup, validDay } from '@/components/TodoLab/model'
import { defineDatabase } from '@jl-org/tool'
import { delay, http, HttpResponse } from 'msw'

const pageSize = 3
const db = defineDatabase<{ state: { key: string; value: Dataset } }>({
  name: 'todo-lab-server',
  stores: { state: {} },
})

function seed(): Dataset {
  const items: [string, number, string, boolean, boolean?][] = [
    ['整理新用户访谈记录', 0, 'research', true],
    ['确认移动端空状态文案', 0, 'design', false],
    ['复核发布检查清单', 0, 'release', true],
    ['同步首页埋点方案', 0, 'research', false],
    ['补齐搜索结果交互稿', 0, 'design', true],
    ['准备周五的产品演示', 1, 'release', true],
    ['招募第二轮测试用户', 1, 'research', false],
    ['检查深色模式对比度', 2, 'design', false],
    ['更新团队使用手册', 4, 'release', true],
    ['归档上周反馈', -1, 'research', false, true],
    ['导出商店预览图', 0, 'design', true, true],
  ]
  return {
    tasks: items.map(([title, offset, tag, linked, done], index) => ({
      id: String(101 + index),
      title,
      due: calendarDay(offset),
      tagIds: [tag],
      meetingId: linked
        ? meeting.id
        : null,
      done: !!done,
    })),
  }
}

// 接口只暴露任务字段，不透传本机数据库里可能存在的额外元数据
function taskRows(state = seed()) {
  return state.tasks.map(({ id, title, due, done, meetingId, tagIds }) => ({ id, title, due, done, meetingId, tagIds }))
}

async function dataset() {
  return taskRows(await db.store('state').get('workspace'))
}

function write(id: string, change?: Change) {
  return db.transaction('state', 'readwrite', async ({ store }) => {
    const records = store('state')
    const tasks = taskRows(await records.get('workspace'))
    const before = tasks.find((task) => task.id === id)
    if (!before) throw new Error('Unknown task')
    const intent = change ?? { kind: 'title', value: `团队更新 · ${new Date().toLocaleTimeString()}` }
    const after = applyChange(before, intent)
    await records.set('workspace', {
      tasks: tasks.map((task) =>
        task.id === id
          ? after
          : task
      ),
    })
    return { before, after }
  })
}

async function respond(request: Request, run: () => Promise<Response>) {
  const latency = request.headers.get('x-lab-slow') === 'yes'
    ? 2600
    : 480
  const failed = () => HttpResponse.json({ message: 'Mock unavailable' }, { status: 503 })
  if (request.headers.get('x-lab-fail') === 'yes') {
    await delay(latency)
    return failed()
  }
  try {
    // 让慢 GET 带着请求开始时的旧快照回来，写则在延迟结束后才提交
    if (request.method !== 'GET') await delay(latency)
    const result = await run()
    if (request.method === 'GET') await delay(latency)
    return result
  }
  catch {
    return failed()
  }
}

export const todoLabHandlers = [
  http.get(
    `${api}/directory`,
    ({ request }) => respond(request, async () => HttpResponse.json({ items: [meeting, ...tags], total: tags.length + 1, next: null })),
  ),
  http.get(`${api}/tasks`, ({ request }) =>
    respond(request, async () => {
      const params = new URL(request.url).searchParams
      const group = params.get('group') as Group
      const page = Number(params.get('page'))
      const today = params.get('today')
      if (!groups.includes(group) || !Number.isSafeInteger(page) || page < 1 || !validDay(today)) {
        return HttpResponse.json({ message: 'Invalid page' }, { status: 400 })
      }
      const { matches, compare } = taskGroup(group, today)
      const tasks = (await dataset()).filter(matches).sort(compare)
      const items = tasks.slice((page - 1) * pageSize, page * pageSize)
      const next = tasks.length > page * pageSize
        ? page + 1
        : null
      return HttpResponse.json({ items, total: tasks.length, next })
    })),
  http.get(`${api}/tasks/:id`, ({ params, request }) =>
    respond(request, async () => {
      const task = (await dataset()).find((item) => item.id === params.id)
      return task
        ? HttpResponse.json(task)
        : new HttpResponse(null, { status: 404 })
    })),
  http.patch(`${api}/tasks/:id`, ({ request, params }) =>
    respond(request, async () => {
      const change = await request.json()
      if (!isChange(change)) return HttpResponse.json({ message: 'Invalid change' }, { status: 400 })
      const { after } = await write(String(params.id), change)
      return HttpResponse.json(
        request.headers.get('x-lab-receipt') === 'id'
          ? { id: after.id }
          : after,
      )
    })),
  http.post(`${api}/push/:id`, ({ params, request }) =>
    respond(request, async () => {
      const { before, after } = await write(String(params.id))
      return HttpResponse.json([after, before])
    })),
]

interface Dataset {
  tasks: Task[]
}
