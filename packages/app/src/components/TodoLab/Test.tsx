import { createDataWorkspace, DataProvider } from '@/data'
import { memo } from 'react'
import { openWorkspace, WorkspaceContext } from './workspace'
import { Workspace } from './WorkspaceView'

const todoWorkspace = createDataWorkspace(openWorkspace)

const TodoLabTest = memo(() => {
  if (!import.meta.env.DEV) return <p className="text-text2 p-6">请在开发模式下使用 Todo Lab 的 MSW 模拟接口。</p>
  return (
    <DataProvider workspace={ todoWorkspace } fallback={ <output className="block p-6">正在恢复任务…</output> }>
      { (workspace) => (
        <WorkspaceContext value={ workspace }>
          <Workspace />
        </WorkspaceContext>
      ) }
    </DataProvider>
  )
})
TodoLabTest.displayName = 'TodoLabTest'

export default TodoLabTest
