---
template: article
task: react-tool-data
subtitle: 用任务 101 串起表、视图、分页和写入确认
---

# 客户端数据层接入指南

任务 101 同时出现在「今天」「会议行动项」和详情里。改一次标题，三个地方都要更新；但「今天」加载失败，不能让会议列表也失效

这里把两件事分开：**一条数据的内容归表管，哪些行排在哪一页归各自的视图管。** 组件订阅两者，不需要父组件转发修改，也不用遍历列表缓存逐份改标题

在仓库根目录执行 `pnpm --filter app dev`，打开 [TodoLab](http://localhost:9977/TodoLab) 即可跟着操作。想先试 API，可以直接运行第二章的内存示例

> 这是 Markcraft 原稿。源码路径以仓库根目录为基准，渲染命令在文末

## 一条任务，两个列表，三处显示

以 TodoLab 的初始数据为例。今天的第一页有 101、102、103，会议的第一页有 101、103、105。两个分页索引都指向任务 101，但只在任务表里保存一行。图中省略了关联的会议名称

```flow TB
今天的分页索引 -> 今天列表
*任务表 -> 今天列表 & 任务详情 & 会议列表
会议的分页索引 -> 会议列表
```

| 概念 | 回答的问题 | 任务 101 的例子 |
| --- | --- | --- |
| `Table<T>` 表 | 同一类数据在哪里共享？ | `tasks` 表保存各列表读到的任务 |
| `Row<T>` 行 | 这条记录确认了什么、现在显示什么？ | `tasks.get(['101'])` 返回行，`row.data` 是展示值 |
| `View` 视图 | 哪些记录属于这个列表？ | 「今天」按完成状态和日期筛选，「会议行动项」按会议 ID 筛选 |
| `Page<T>` 接口分页 | 服务端这次返回了什么？ | `items` 是这一页的任务，`total` 是整个视图的总数，`next` 是下一页页码 |
| `PageIndex` 分页索引 | 客户端怎样找回这一页？ | 按顺序保存 `rowKeys`、`total`、`next` 等信息，不再复制任务内容 |

一个视图可以有多页。一行也可以属于多个视图，或只在详情中出现。**同一张表内，主键相同才共享内容，视图键相同才共享查询**

### 一页响应怎样拆开

以「今天」为例，`fetch(page, signal)` 发出请求，服务端筛选、排序、分页后返回 `{ items, total, next }`。视图校验每条记录，按返回顺序提取行键。下图用 101 简写行键，实际值是字符串 `'["tasks","row","101"]'`

```tree list
今天的第一页 | 初始数据示意
  任务表 tasks | 按主键更新行
    101 | 整理新用户访谈记录
    102 | 确认移动端空状态文案
    103 | 复核发布检查清单
  今天视图 | 在查询缓存里保存分页索引
    rowKeys | 101、102、103
    total | 5 条符合条件，不是本页的 3 条
    next | 请求第 2 页
```

另一个列表返回任务 101 时，仍更新同一行，但把行键记在自己的分页索引里。接口响应见 `packages/app/src/mocks/handlers/todoLab.ts:94-110`，从 `items` 提取 `rowKeys` 的代码见 `packages/app/src/data/view.ts:115-129`

### 谁负责哪一部分

| 层 | 负责 | 不负责 |
| --- | --- | --- |
| 业务代码 | 主键、校验、接口、筛选、排序、草稿 | 自己遍历缓存、维护写盘队列 |
| TanStack Query | 发请求、缓存各视图的分页索引、重试、取消和失效 | 推断两个接口返回的是同一条任务 |
| TanStack DB | 响应式集合、订阅和跨表 JOIN | 判断哪个响应可接受、失败该撤销什么 |
| `@/data` | 把分页拆成行与索引，按行协调读写，计算列表成员和总数 | 决定「今天」的日期边界等业务规则 |
| `SnapshotStorage` | 在事务中保存已确认数据和首屏恢复信息，传入 `createIndexedStorage` 的返回值即可使用 IndexedDB | 保存未提交草稿、断网后自动补发请求 |

公开入口在 `packages/app/src/data/index.ts:1-7`。下文的代码框中，标有文件名和行号的是项目源码；标为「示例」的代码用于说明接入方式

## 跑通最小示例：改一次标题

这个示例用一条笔记模拟服务端，不需要浏览器、数据库或版本号。在 `packages/app` 下把整段保存为临时文件 `notes-demo.ts`，执行 `bun run notes-demo.ts`。在应用源码中可把相对导入换成 `@/data`

```ts title="示例 · notes-demo.ts（仅内存）"
import { isRecord, isStr } from '@jl-org/tool'
import { createDataSession, defineTable, defineView } from './src/data'

type Note = { id: string; title: string }
let saved: Note = { id: '101', title: '初稿' }
const session = createDataSession({})
const getPrimaryKey = (note: Note) => [note.id] as const

const notes = defineTable<Note>(session, {
  name: 'notes',
  getPrimaryKey,
  validate: (raw): raw is Note =>
    isRecord(raw) && isStr(raw.id) && isStr(raw.title),
})

const all = defineView(notes, {
  key: ['all'],
  matches: () => true,
  fetch: async () => ({ items: [saved], total: 1, next: null }),
})

const rename = notes.command<Note>({
  getPrimaryKey,
  optimistic: (note, input) => ({ ...note, title: input.title }),
  request: async (input) => {
    saved = { ...saved, title: input.title }
    return { type: 'confirmed', data: saved }
  },
})

try {
  const { pages } = await session.client.fetchInfiniteQuery(all.queryOptions)
  const print = () => {
    const rows = [...notes.collection.values()]
    const { items } = all.buildListResult(pages, rows)
    console.log(items[0].data.title, notes.confirmed(['101'])?.title)
  }
  print()
  const pending = rename({ id: '101', title: '定稿' })
  print()
  await pending
  print()
}
finally {
  await session.dispose()
}
```

| 输出时机 | 列表展示值 | 表中已确认值 |
| --- | --- | --- |
| 首次查询后 | 初稿 | 初稿 |
| 已提交，尚未收到回执 | 定稿 | 初稿 |
| 收到完整回执后 | 定稿 | 定稿 |

三次 `print()` 复用同一份 `pages`。变化的是表里的行，`buildListResult()` 每次按原有行键取出当前展示值。删掉 `optimistic` 再试，第二行就会变成「初稿 初稿」，请求和确认流程不变

## 分清主键、行键和视图键

判断一个参数该放在哪里，可以问：**换掉这个值，还是同一条记录吗？** 改日期后仍是任务 101，所以日期可以是列表筛选条件，却不是任务主键

| 名称 | 示例 | 用途 |
| --- | --- | --- |
| 业务 ID | `'101'` | 拼接接口路径、关联业务数据 |
| 主键 `PrimaryKey` | `['101']` | 在一张表内定位行，交给 `get`、`refresh`、`retryCheck` |
| 行键 `row.key` | `'["tasks","row","101"]'` | 集合、写队列、分页索引和磁盘共用的稳定字符串 |
| 视图键 `ViewKey` | `['list', { group, today }]` | 区分同一张表上的不同查询，不含页码 |
| 完整查询键 | `['tasks', 'view', 'list', { group, today }]` | 由核心补齐前缀，交给 TanStack Query |

````tabs
## 单字段主键

任务和目录是两张表。即使两张表里出现相同的业务 ID，表名也会把它们区分开。

```ts src=packages/app/src/components/TodoLab/workspace.ts lines=22-32 hl=24,30 title="TodoLab/workspace.ts · 注册两张表"
```

## 联合主键

如果把标签绑定独立建表，任务 101 下的 `design` 和 `release` 必须分开编辑。测试里的 `taskTags` 用两个字段定位一条绑定；TodoLab 本身仍把标签 ID 放在 `task.tagIds` 数组里。

```ts src=packages/app/src/data/__tests__/primaryKey.test.ts lines=6-20 hl=8,14 title="primaryKey.test.ts · 一条任务与标签的绑定"
```

`links.get(['101', 'design'])` 与 `links.get(['101', 'release'])` 命中不同行。前一条绑定的写请求即使很慢，也不会阻塞后一条。

## 多参数视图

目录只需要 `['directory']`。四个任务列表共用一个分页接口，但分组和日期不同，不能共用一个查询结果。

```ts src=packages/app/src/components/TodoLab/workspace.ts lines=50-62 hl=51,58-60 title="TodoLab/workspace.ts · 视图键和请求参数"
```

`page` 由 `useInfiniteQuery` 通过 `pageParam` 提供。把页码写进视图键，会把同一列表的不同页拆成多份查询。
````

主键和视图键都用**非空数组**。主键每段只能是非空字符串或有限数字；`101` 和 `'101'` 不同。视图参数应能用 JSON 序列化，注册后不要原地修改。`hashKey` 会稳定排列普通对象的字段，但保留数组顺序。实现见 `packages/app/src/data/keys.ts:3-35`

```ts title="示例 · 已有任务对象 task 时"
const primaryKey = tasks.getPrimaryKey(task)   // ['101']
const row = tasks.get(primaryKey)             // 当前内存中的行，未加载时为 undefined
const key = tasks.getRowKey(task)             // 与 tasks.storageKey(primaryKey) 相同
const stored = await session.inspect(key)     // 等已入队写入完成后读取磁盘备份
```

## 接到 React：从工作区到列表和详情

按下面四步接一个页面。表和视图在工作区工厂里注册一次，组件只订阅。需要新增列表时，加视图和消费者即可，不必给每条修改命令补一段更新缓存的逻辑

### 第一步：创建会话，列出启动时需要的视图

`openWorkspace()` 每次创建新的会话。TodoLab 关闭查询重试和重新聚焦重查，是为了让模拟的失败留在界面上；省略 `defaultOptions` 就沿用 TanStack Query 的默认策略。`onEvent` 只用于观察

```ts src=packages/app/src/components/TodoLab/workspace.ts lines=9-26 hl=11-13,22-25 title="TodoLab/workspace.ts · 会话和任务表"
```

工厂返回三部分：`session` 持有请求和存储，`value` 暴露给页面，`startup` 只列需要恢复首屏的视图。TodoLab 返回目录和四个任务列表，见 `packages/app/src/components/TodoLab/workspace.ts:139-159`。**加入 `startup` 表示尝试读备份，不会替组件发起查询**

### 第二步：在页面外创建管理器

`createDataWorkspace` 放在组件外，同一工作区的多个 `DataProvider` 共享一次打开。`DataProvider` 在恢复期间显示 `fallback`，准备好后才挂载 `QueryClientProvider` 并把 `value` 传给子组件。业务 Context 由页面自己提供

```tsx src=packages/app/src/components/TodoLab/Test.tsx lines=1-19 hl=6,11-17 title="TodoLab/Test.tsx · 页面入口"
```

这里的两个 `workspace.ts` 职责不同：`packages/app/src/data/workspace.ts:8-47` 管开关和交接，`packages/app/src/components/TodoLab/workspace.ts:9-32` 管业务装配。切换账号或工作区时使用各自的管理器、存储命名空间和 React `key`

### 第三步：分别订阅分页和行

1. `view.queryOptions` 是分页查询配置。传给 `useInfiniteQuery` 后，组件可以读取分页索引、加载状态和错误
2. `useTasks()` 通过 `useLiveQuery` 订阅共享行。没有关联需求时，可以直接订阅 `tasks.collection`
3. `view.buildListResult(pages, rows)` 按分页索引取出当前行，计算展示列表和总数，不发请求也不修改分页缓存。例如今天有 5 条任务，只加载了第一页的 3 条，`items.length` 是 3，`total` 是 5。列表显示 `row.data`，React 列表键用 `row.key`

```tsx src=packages/app/src/components/TodoLab/TaskList.tsx lines=16-26 hl=19-23 title="TaskList.tsx · 两份订阅合成一份列表"
```

每个列表单独调用自己的 `refetch()` 和 `fetchNextPage()`，见 `packages/app/src/components/TodoLab/TaskList.tsx:55-87`。详情从同一组响应式行里按选中 ID 取一行，不从某个列表的第一页复制任务

### 第四步：需要关联时，在共享表上做 JOIN

TodoLab 先在 `references` 的业务 ID 上建立索引，再用 `task.data.meetingId` 关联 `source.data.id`。这里比较的是接口字段，不是序列化后的行键。用左连接，解除关联后任务仍然存在，只是没有会议名称了

````tabs
## 一次建立关联

```ts src=packages/app/src/components/TodoLab/workspace.ts lines=33-48 hl=33,36-38,46 title="TodoLab/workspace.ts · 共享会议关联"
```

## 列表和详情读同一组行

```ts src=packages/app/src/components/TodoLab/useTasks.ts lines=6-15 hl=8-10 title="useTasks.ts · 从关联结果找到选中行"
```

## 工作区负责请求目录

工作区组件负责主动查询目录，见 `packages/app/src/components/TodoLab/WorkspaceView.tsx:15-17`。其他消费者只订阅现有分页和目录行，避免每个任务组件挂载时都重读目录。

```ts src=packages/app/src/components/TodoLab/useTasks.ts lines=17-27 hl=20-22 title="useTasks.ts · 订阅目录的服务端顺序"
```
````

## 保存标题：什么时候才算改完

**输入、提交、确认、写盘是四个不同的时刻。** 在详情里输入标题时，只有草稿改变。点击保存后，命令才进入任务 101 的队列。下面是启用乐观更新、接口返回完整任务时的路径

```sequence num
participants:详情,任务表,服务端,磁盘
详情 -> 任务表: 提交新标题
任务表 --> 详情: 发布预测值
note 详情,任务表: 两个列表也订阅同一行
任务表 -> 服务端: PATCH 任务 101
服务端 --> 任务表: 返回完整任务
任务表 --> 详情: 发布确认值
任务表 -> 磁盘: 排队备份确认值
```

### 命令声明和执行入口

`tasks.command()` 只创建函数。`getPrimaryKey` 从本次操作输入定位已存在的行，`optimistic` 描述本次预测，`request` 只提交这次修改。`label` 是可选的展示信息，不决定执行顺序

```ts src=packages/app/src/components/TodoLab/workspace.ts lines=65-70 hl=67-69 title="TodoLab/workspace.ts · 定义写命令"
```

1. 表单提交时调用 `save(id, { kind: 'title', value: title })`，见 `packages/app/src/components/TodoLab/TaskDetail.tsx:44-50`。`kind` 是 TodoLab 的业务字段，不是核心库的协议
2. `save()` 记录本次草稿，再调用 `execute(edit)`。响应回来时，只有仍对应这次提交的草稿才可清空，见 `packages/app/src/components/TodoLab/workspace.ts:92-125`
3. 核心在入队前就创建 `settled`。即使订阅者在第一次行更新中同步提交下一笔，也要等前一笔结束才能发送。同一行按入队顺序提交，不同行可以并行。`sequence` 是表内递增的操作序号，供调试台展示，不参与调度。见 `packages/app/src/data/table.ts:228-289`
4. 收到完整回执或校验通过后，先移除本次操作，再调用 `applyConfirmedRows([next], 'writeConfirmation')`。内部的 `applyConfirmedBatch()` 合并确认值、通知相关视图、重建行并排队写盘。命令完成不代表磁盘事务已经提交，见 `packages/app/src/data/table.ts:146-185`

### 为什么一次保存会多次更新行

`rebuildRow()` 更新内存中的一行，不发送请求。以任务 101 从「初稿」改成「定稿」、服务端去掉标题两端空格为例，启用乐观更新并返回完整任务时，只发 **一次 PATCH**，订阅者会看到三个阶段：

| 时机 | `row.data.title` 展示值 | `row.confirmed.title` 确认值 | `row.pending` 中的阶段 |
| --- | --- | --- | --- |
| 入队，立即显示预测 | `' 定稿 '` | `'初稿'` | `['queued']` |
| 轮到这笔，开始请求 | `' 定稿 '` | `'初稿'` | `['sending']` |
| 采纳回执，同时撤下本次预测 | `'定稿'` | `'定稿'` | `[]` |

如果后面还有一笔修改，最后一步会在新确认值上继续重放它的预测。明确拒绝时，调用方收到错误，但 `settled` 仍会正常结束，下一笔可以继续。仅 ID 回执还会经历 `checking`，校验失败时停在 `checkFailed`，此时 `settled` 还没结束

```ts src=packages/app/src/data/table.ts lines=58-70 hl=59-62 title="table.ts · rebuildRow 将展示值和操作状态一起写入集合"
```

### 为什么失败后不用恢复整行旧快照

`row.confirmed` 是最近接受的确认值，可能来自启动备份。`row.data` 是在它上面按顺序重放剩余预测得到的展示值。`row.pending` 有内容不代表一定有预测：未配置 `optimistic` 的操作也需要等待服务端

```ts src=packages/app/src/data/table.ts lines=40-50 hl=44-49 title="table.ts · applyOptimisticUpdates 只负责重放预测"
```

例如先改名，再标为完成。改名被明确拒绝时，只移除改名操作；完成操作仍能在原确认值上重放。如果恢复整行旧快照，第二个操作也会消失。预测函数要保持纯净，传入“设为已完成”，而不是“把当前值取反”

### 写入响应和行来源有什么区别

`WriteResponse<T>` 表示写入接口告诉了我们什么。`confirmed` 带回完整行，`accepted` 只表示请求已受理，还要调用 `read` 取得完整行。两条路径最终都以 `writeConfirmation` 更新表，不把 ID 当成一行保存

`RowSource` 让表和自定义 `merge` 区分数据的用途。普通详情 GET 属于 `queryResult`，为确认写入而发出的 GET 属于 `writeConfirmation`。服务端主动通知的变更用 `serverEvent`，恢复或合并磁盘备份用 `diskCache`

```ts src=packages/app/src/data/table.ts lines=323-333 hl=327,331-333 title="table.ts · 行来源与写入响应"
```

````tabs
## 返回完整行

适配器返回 `{ type: 'confirmed', data }`。核心校验主键后采用返回值，不再 GET 详情。服务端若修整了标题，以回执为准。成员变化导致的列表重查是另一件事。

## 只返回 ID

适配器先核对 ID，再返回 `{ type: 'accepted', read }`。核心调用 `read(signal)` 获取完整行。读取失败后保留预测，状态变为 `checkFailed`，暂停这一行；`tasks.retryCheck([id])` 只重试 GET，不重复 PATCH。

```ts src=packages/app/src/components/TodoLab/transport.ts lines=118-132 hl=122-126,129 title="transport.ts · 把两种响应转为 WriteResponse"
```

无版本时，专用校验 GET 只要结构和主键正确就结束预测，即使暂时读到旧标题。这与提交之前发出的普通 GET 不同。回归用例见 `packages/app/src/data/__tests__/session.test.ts:262-279`。

## 明确拒绝或结果未知

`request` 抛错按**明确拒绝**处理。TodoLab 的写入 503 表示没有提交；核心撤下本次预测，页面保留可重试的草稿。

真实网络超时并不能证明服务端没有提交。接入前要明确幂等和查证策略，不能把结果未知直接当作明确拒绝，也不能盲目重发。
````

## 换列表时，成员与总数如何变化

`matches` 判断一行是否属于**整个视图**，不是判断它应该出现在第几页。TodoLab 的会议条件独立于完成状态，所以完成任务和解除会议关联会影响不同的列表

```ts src=packages/app/src/components/TodoLab/model.ts lines=29-39 hl=30-37 title="model.ts · 业务提供归组和排序规则"
```

以下每一行都是从同一条未完成、今天到期、已关联会议的任务出发，分别执行一次操作

| 操作 | 今天 | 接下来 | 已完成 | 会议行动项 |
| --- | --- | --- | --- | --- |
| 只改标题 | 原位更新 | 不变 | 不变 | 原位更新 |
| 标记完成 | −1 | 不变 | +1 | 仍保留 |
| 改到明天 | −1 | +1 | 不变 | 总数不变，可能重排 |
| 解除会议关联 | 仍保留 | 不变 | 不变 | −1 |

1. **待确认时**，`buildListResult()` 对比 `row.confirmed` 和 `row.data` 的归属，用净变化修正总数。连续操作不会每点一次就重复加减。见 `packages/app/src/data/view.ts:171-208`
2. **确认后**，已有行的变化通知各视图。成员变更或排序依据变化才记录迁移、使相关查询失效。产生本次分页数据的视图跳过自己的通知，避免重复计数。见 `packages/app/src/data/view.ts:35-61`
3. **分页回来后**，新首屏只吸收请求发出前已确认的迁移。请求期间刚确认的操作仍保留，下一页也不会替换首屏。见 `packages/app/src/data/view.ts:30-33` 和 `packages/app/src/data/view.ts:111-145`

默认不传 `compare`，按服务端跨页顺序展示，新迁入行暂时追加到已加载列表末尾，刷新后归位。若客户端能复现服务端排序且希望立即重排，再提供比较器，并用唯一主键打破平局。当前页数和已加载行数不能推导整个视图的 `total`

## 旧请求、推送和版本号

默认接口只需返回 `{ items, total, next }`，从第 1 页开始，末页 `next: null`。既不要求行版本，也不要求分页版本。没有版本时，客户端能识别本次会话里已知的先后关系，不能证明服务端副本一定最新

```sequence num
participants:今天列表,任务表,服务端
今天列表 -> 任务表: 记录普通读取的起点
今天列表 -> 服务端: GET 第一页
任务表 -> 服务端: PATCH 101 改名
服务端 --> 任务表: 确认 101 的新标题
服务端 --> 今天列表: 旧分页迟到，含 101 和 102
今天列表 -> 任务表: 按行检查这次读取
note 今天列表,任务表: 跳过旧的 101，仍可接收 102
```

普通查询发出前，`beginRead()` 记住起点。无版本时，响应回来若该行仍在写入，或期间已经接受了更新、结束了写入，就跳过这行。启动时的磁盘值也不能覆盖已有内存确认值。见 `packages/app/src/data/table.ts:79-83`、`packages/app/src/data/table.ts:112-129` 和 `packages/app/src/data/table.ts:276-287`

````tabs
## 详情或批量重读

分页视图已自动记录起点。独立详情用 `refresh`，它先等目标行的写队列结束。自行批量请求时，必须在发请求**之前**取得接收函数。

```ts title="示例 · 两种独立读取入口"
await tasks.refresh([id], (signal) => api.detail(id, signal))

const accept = tasks.beginRead()
const rows = await api.batch(ids, session.signal)
accept(rows)
```

## 收到推送

直接处理推送时调用 `tasks.handleServerEvent(rows)`。配置了可靠的行版本 `revision`，表就按版本合并；否则忽略消息内容，将本表的视图查询标记为失效，默认重查活跃视图

`applyConfirmedRows()` 用于合并已有的确认数据，例如写入结果或磁盘备份，不接受 `serverEvent`。更新一行不代表要重查列表：只改标题时，各列表直接显示新标题；改变归组或排序时，才由受影响的视图安排重查

```ts src=packages/app/src/data/table.ts lines=85-98 hl=87-92,96-97 title="table.ts · 分开处理服务端事件和已确认的行"
```

TodoLab 已知任务主键，选择把同一批消息合并为一次详情重读，而不是让所有任务列表失效。此时实际入表的是详情查询的 `queryResult`

```ts src=packages/app/src/components/TodoLab/workspace.ts lines=127-137 hl=129-132 title="TodoLab/workspace.ts · 乱序推送转换为一次重读"
```

## 后端提供可靠版本

| 可选配置 | 生效范围 |
| --- | --- |
| 表的 `revision(row)` | 只比较同一主键。默认拒绝旧版本，同版本保留原值。业务 `validate` 要校验版本字段 |
| 分页的 `version` | 拒绝比当前视图首屏更旧的分页。与行版本默认互不比较 |
| 视图的 `sharedRevision: true` | 只在两者来自同一递增序列时使用，才可按分页版本判断哪些行迁移已经包含在内 |

需要自定义字段合并时可提供纯函数 `merge`，内存与磁盘共用。输入先经过 `validate`，结果也必须通过校验且不能改变主键。不要拿客户端时间、缓存更新时间或当前页最大行版本冒充服务端快照版本。见 `packages/app/src/data/__tests__/session.test.ts:663-687`。
````

## 退出、重进与磁盘缓存

`createDataSession({})` 只用内存。配置 `storage` 后，已确认行、首屏分页索引和首屏尚未吸收的已确认迁移可以写盘。**重进时不是恢复上次加载过的所有页**：只读 `startup` 视图的首屏，以及恢复这些迁移所需的行。草稿、未确认操作、请求序号和错误不写盘

```flow TB
最后一个订阅离开 -> 停止接收旧结果 -> 等待已入队的写入和清理 -> 关闭旧连接
关闭旧连接 -> 再次打开会话 -> 恢复首屏 -> 挂载活跃查询
```

- **打开**：同一工作区重进先等待上次释放。等待期间又离开就不再启动。`session.restoreFromDisk(views)` 并行调用各视图的 `view.restoreFirstPageFromDisk(storage, signal)`，只读磁盘，不发请求。默认最多等待 600 ms，超时后忽略迟到结果。挂载后由活跃查询按各自策略校验数据。见 `packages/app/src/data/session.ts:42-68`
- **写入**：分页重查可能跨多页。第 1 页成功、第 2 页失败时，查询仍持有旧分页，因此只有整轮成功才提交新的首屏备份。见 `packages/app/src/data/view.ts:93-108`
- **关闭**：`dispose()` 中止旧请求结果，等待已经排队的备份、清理和资源释放，再关闭连接。不等待尚未确认的网络修改。浏览器进程退出不保证异步写入完成。见 `packages/app/src/data/session.ts:70-84`

`row.fromDisk` 与 `page.fromDisk` 分别标记行和分页的来源。会议列表校验了 101 的标题，并不代表「今天」的总数和顺序也校验过。列表头看分页状态，任务行和详情看行状态

````tabs
## 恢复哪些行

首屏只存有序行键，恢复时把还没归位的迁入行一起读出。这样改期已成功、列表重查却失败时，断网再打开仍能看到已确认的变更。

```ts src=packages/app/src/data/view.ts lines=148-163 hl=153-154,158-161 title="view.ts · 按行键恢复首屏"
```

## 刷新和清理

```ts title="示例 · 各操作相互独立，按需选择"
// 按表名使查询失效，默认重查活跃查询
await session.client.invalidateQueries({ queryKey: ['tasks'] })

// 匹配任意日期的「今天」视图
await session.client.invalidateQueries({
  queryKey: ['tasks', 'view', 'list', { group: 'today' }],
})

// 只刷新指定视图，不匹配相同前缀的其他视图
await session.client.invalidateQueries({
  queryKey: views.today.queryOptions.queryKey, exact: true,
})

// 仅删除 tasks 表的磁盘备份，不动内存和页面
const cleared = await session.clearDiskCache('tasks')
```

`invalidateQueries` 和 `removeQueries` 都不删除磁盘备份。`clearDiskCache` 清除该表的行、分页和已确认迁移，不清草稿、不取消请求。已排队的写入先完成；清理后才返回的请求仍可重新备份。成功返回 `true`；未启用存储、已释放或清理失败返回 `false`，存储错误通过 `onEvent` 报告。

## 接入自己的存储

`SnapshotStorage` 要提供按输入顺序批量读取的 `read(keys)`、原子读写 `transaction(run)` 和 `close()`。一个事务内的后续合并要能读到前面写入的结果；失败整批回滚。支持磁盘清理时，还需实现左闭右开的 `deleteRange`。

```ts src=packages/app/src/data/storage.ts lines=27-43 hl=29,32,37-40 title="storage.ts · 一个批次对应一个事务"
```

事务内只等待本事务的数据库请求，不要在里面等待网络。数据库名需要隔离账号、工作区和不兼容的结构。非 React 环境由调用方执行 `await session.restoreFromDisk(views)`，结束时 `await session.dispose()` 后才能重开同一份备份。
````

## 在 TodoLab 验证接入

开发模式打开 [TodoLab](http://localhost:9977/TodoLab)，展开「数据调试台」。以下操作以初始任务 101 为例；如果已编辑过演示数据，先选一条未完成、今天到期且关联了会议的任务。观察调试台里的界面值、已确认值、磁盘值和请求日志

| 想验证什么 | 操作 | 应看到什么 |
| --- | --- | --- |
| 共享一行 | 勾选慢请求，在详情改名并保存 | 今天和会议列表同时显示预测。确认后磁盘更新，完整回执不额外 GET 详情 |
| 独立分页 | 点击「仅今天列表 503」，再给会议列表加载更多 | 今天保留已有内容并提示失败，会议列表仍能翻页 |
| 拒绝与草稿 | 勾选「下次写入 503」再保存标题 | 列表撤销该次预测，详情保留草稿 |
| 校验重试 | 勾选「PATCH 只返回 ID」和「下次 ID 校验失败」，保存后点「只重试校验」 | 一次 PATCH、两次详情 GET，没有第二次 PATCH |
| 旧请求 | 勾选慢请求，点「后台重读」，取消慢请求后立即改名 | 新标题先确认，旧分页回来后不能把它改回去 |
| 迁移和恢复 | 标记完成，等写盘日志出现后模拟断网并重载 | 今天少一条，已完成多一条，会议仍保留。恢复网络后校验各自分页 |

TodoLab 使用 MSW 模拟接口。`todo-lab-server` 是模拟服务端数据，`todo-lab-cache` 是客户端备份，两者不可混用。当前交接机制针对单窗口 SPA，不提供多窗口同步或离线补发

```bash title="在仓库根目录执行"
# 运行数据层测试
pnpm exec vitest run packages/app/src/data

# 将本文渲染为包含图表、标签页和真实源码的单文件 HTML
markcraft render packages/app/src/data/README.md --single-file
```

按问题找用例：联合主键与写队列见 `packages/app/src/data/__tests__/primaryKey.test.ts:22-42`，多页刷新失败后恢复见 `packages/app/src/data/__tests__/session.test.ts:335-353`，快速离开又重进见 `packages/app/src/data/__tests__/Provider.test.tsx:7-52`
