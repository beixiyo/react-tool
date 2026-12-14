import { isArr, isBool, isRecord, isStr } from '@jl-org/tool'

export const api = '/api/todo-lab'
export const groupLabels = { today: '今天', upcoming: '接下来', done: '已完成', meeting: '会议行动项' }
export const groups = Object.keys(groupLabels) as Group[]
export const meeting = { id: 'weekly', title: '周一产品例会' }
export const tags = [
  { id: 'design', title: '设计' },
  { id: 'research', title: '调研' },
  { id: 'release', title: '发布' },
]

export function calendarDay(offset = 0, date = new Date()) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset)
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-')
}

/** 日历日期按本地年月日构造，不能按 UTC 时间点解析 */
export function pickerDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function validDay(value: unknown): value is string {
  if (!isStr(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return calendarDay(0, pickerDate(value)) === value
}

export function taskGroup(group: Group, today: string) {
  const matches = (task: Task) => {
    if (group === 'meeting') return task.meetingId === meeting.id
    if (task.done) return group === 'done'
    return task.due <= today
      ? group === 'today'
      : group === 'upcoming'
  }
  const compare = (a: Task, b: Task) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id)
  return { matches, compare }
}

export function isReference(value: unknown): value is Reference {
  if (!isRecord(value)) return false
  const { id, title } = value
  return isStr(id) && !!id && isStr(title) && !!title.trim() && title.length <= 100
}

export function isTask(value: unknown): value is Task {
  if (!isReference(value)) return false
  const { done, due, tagIds, meetingId } = value as Task
  return isBool(done) && validDay(due) && (meetingId === null || meetingId === meeting.id)
    && isArr(tagIds) && tagIds.every((id) => tags.some((tag) => tag.id === id)) && new Set(tagIds).size === tagIds.length
}

export function isChange(value: unknown): value is Change {
  if (!isRecord(value)) return false
  const patch = value as Change
  switch (patch.kind) {
    case 'title':
      return isStr(patch.value) && !!patch.value.trim() && patch.value.length <= 100
    case 'due':
      return validDay(patch.value)
    case 'done':
    case 'meeting':
      return isBool(patch.value)
    case 'tag':
      return isBool(patch.value) && tags.some((tag) => tag.id === patch.tagId)
    default:
      return false
  }
}

/** 只描述本次意图。标签按边设置，不用含其它待确认操作的数组覆盖远端 */
export function applyChange(task: Task, change: Change): Task {
  switch (change.kind) {
    case 'title':
      return { ...task, title: change.value.trim() }
    case 'due':
      return { ...task, due: change.value }
    case 'done':
      return { ...task, done: change.value }
    case 'meeting':
      return {
        ...task,
        meetingId: change.value
          ? meeting.id
          : null,
      }
    case 'tag': {
      const ids = new Set(task.tagIds)
      if (change.value) ids.add(change.tagId)
      else ids.delete(change.tagId)
      return { ...task, tagIds: [...ids] }
    }
  }
}

export type Group = keyof typeof groupLabels
export interface Reference {
  id: string
  title: string
}
export interface Task extends Reference {
  due: string
  done: boolean
  meetingId: string | null
  tagIds: string[]
}
export type Change =
  | { kind: 'title' | 'due'; value: string }
  | { kind: 'done' | 'meeting'; value: boolean }
  | { kind: 'tag'; tagId: string; value: boolean }
