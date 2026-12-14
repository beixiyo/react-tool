import { useLiveQuery } from '@tanstack/react-db'
import { useInfiniteQuery } from '@tanstack/react-query'
import { meeting } from './model'
import { useWorkspace } from './workspace'

export function useTasks() {
  const { joined, selected } = useWorkspace()
  const { data: rows } = useLiveQuery(joined)
  const id = selected.value
  const active = rows.find((row) => row.data.id === id) ?? rows.reduce((first, row) =>
    row.data.id < first.data.id
      ? row
      : first, rows[0])
  return { rows, active }
}

export function useDirectory() {
  const { directory, references } = useWorkspace()
  // Workspace 负责请求目录，任务行只订阅分页顺序，避免挂载时重复请求
  const { data } = useInfiniteQuery({ ...directory.queryOptions, enabled: false })
  const { data: rows } = useLiveQuery(references.collection)
  const { items } = directory.buildListResult(data?.pages ?? [], rows)
  return {
    meetingTitle: items.find((row) => row.data.id === meeting.id)?.data.title,
    tags: items.filter((row) => row.data.id !== meeting.id).map((row) => row.data),
  }
}
