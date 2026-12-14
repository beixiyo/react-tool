import type { DataEvent, Page, WriteResponse } from '@/data'
import { isArr, isRecord } from '@jl-org/tool'
import { signal } from '@preact/signals-react'
import type { Change, Group, Reference, Task } from './model'
import { api, isTask } from './model'

const offlineKey = 'todo-lab:offline'

export function createTransport() {
  const slow = signal(false)
  const idOnly = signal(false)
  const failWrite = signal(false)
  const failCheck = signal(false)
  const failGroup = signal<Group | null>(null)
  const offline = signal(false)
  const events = signal<Trace[]>([])
  const diskRevision = signal(0)
  let sequence = 0
  try {
    offline.value = sessionStorage.getItem(offlineKey) === '1'
  }
  catch { /* 仍可在当前会话模拟 */ }

  function log(message: string) {
    try {
      events.value = [{ id: ++sequence, time: new Date().toLocaleTimeString(), message }, ...events.peek().slice(0, 39)]
    }
    catch { /* 调试台异常不能影响真实请求 */ }
  }

  function onEvent(event: DataEvent) {
    switch (event.type) {
      case 'persisted':
        diskRevision.value++
        log(`已写盘 · ${event.keys.length} 条记录`)
        break
      case 'restored':
        log(`首屏恢复 · ${event.key}`)
        break
      case 'stale':
        log(`忽略过期读取 · ${event.key}`)
        break
      case 'storageError':
        log(`存储不可用 · ${String(event.error)}`)
        break
    }
  }

  async function send(url: string, options: RequestOptions) {
    const { method = 'GET', signal, body, fail, partial } = options
    const label = `${method} ${url}`
    log(`${label} →`)
    const response = await fetch(`${api}${url}`, {
      method,
      signal,
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        'x-lab-fail': offline.peek() || fail
          ? 'yes'
          : 'no',
        'x-lab-slow': slow.peek() && method !== 'POST'
          ? 'yes'
          : 'no',
        'x-lab-receipt': partial
          ? 'id'
          : 'full',
      },
      body: body && JSON.stringify(body),
    })
    log(`${response.status} ${label}${
      partial
        ? ' · 仅 ID'
        : ''
    }`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return response.json()
  }

  function detail(id: string, signal: AbortSignal, fail = false): Promise<Task> {
    return send(`/tasks/${id}`, { signal, fail })
  }

  return {
    log,
    onEvent,
    events,
    diskRevision,
    slow,
    idOnly,
    failWrite,
    failCheck,
    failGroup,
    offline,
    setOffline(value: boolean) {
      offline.value = value
      try {
        sessionStorage.setItem(
          offlineKey,
          value
            ? '1'
            : '0',
        )
      }
      catch {
        log('模拟断网只在当前页面有效')
      }
    },
    detail,
    directory(signal: AbortSignal): Promise<Page<Reference>> {
      return send('/directory', { signal })
    },
    list(group: Group, today: string, page: number, signal: AbortSignal): Promise<Page<Task>> {
      const fail = failGroup.peek() === group
      if (fail) failGroup.value = null
      return send(`/tasks?group=${group}&page=${page}&today=${today}`, { signal, fail })
    },
    async patch(id: string, body: Change, signal: AbortSignal): Promise<WriteResponse<Task>> {
      const fail = failWrite.peek()
      failWrite.value = false
      const data: unknown = await send(`/tasks/${id}`, { method: 'PATCH', signal, body, fail, partial: idOnly.peek() })
      if (isTask(data)) return { type: 'confirmed', data }
      if (!isRecord(data) || !('id' in data) || data.id !== id) throw new Error('Invalid write response')
      return {
        type: 'accepted',
        read(signal) {
          const fail = failCheck.peek()
          failCheck.value = false
          return detail(id, signal, fail)
        },
      }
    },
    async push(id: string, signal: AbortSignal) {
      const rows: unknown = await send(`/push/${id}`, { method: 'POST', signal })
      if (!isArr(rows) || !rows.length || !rows.every((row) => isTask(row) && row.id === id)) throw new Error('Invalid push')
    },
  }
}

interface Trace {
  id: number
  time: string
  message: string
}

interface RequestOptions {
  signal: AbortSignal
  method?: 'GET' | 'PATCH' | 'POST'
  body?: Change
  fail?: boolean
  partial?: boolean
}
