import type { SpeakToTxt } from '@jl-org/tool'
import type { TargetAndTransition, Transition } from 'motion/react'
import type { ComponentType, ReactNode, Ref, RefObject } from 'react'
import type { VoiceRecorderPanelRenderContext } from '../LiveWaveAudio'
import type { TextareaCounterColor } from '../Textarea'

/**
 * 提示词模板接口
 */
export interface PromptTemplate {
  /** 唯一标识符 */
  id: string
  /** 模板标题 */
  title: string
  /** 模板内容 */
  content: string
  /** 模板描述 */
  description?: string
  /** 模板分类 */
  category: PromptCategory
  /** 图标 */
  icon?: ReactNode
  /** 是否为用户自定义模板 */
  isCustom?: boolean
  /** 创建时间 */
  createdAt?: number
  /** 使用次数 */
  usageCount?: number
  /** 标签 */
  tags?: string[]
}

/**
 * 提示词分类
 */
export type PromptCategory =
  | 'code'
  | 'debug'
  | 'document'
  | 'explain'
  | 'optimize'
  | 'test'
  | 'translate'
  | 'custom'

/**
 * 提示词分类配置
 */
export interface PromptCategoryConfig {
  key: PromptCategory
  icon: ReactNode
}

/**
 * 输入历史记录
 */
export interface InputHistory {
  /** 唯一标识符 */
  id: string
  /** 输入内容 */
  content: string
  /** 创建时间 */
  timestamp: number
  /** 使用的模板 ID（如果有） */
  templateId?: string
}

/**
 * 自动补全建议
 */
export interface AutoCompleteSuggestion {
  /** 建议文本 */
  text: string
  /** 建议类型 */
  type: 'template' | 'history' | 'keyword'
  /** 匹配的模板或历史记录 */
  source?: PromptTemplate | InputHistory
  /** 匹配度分数 */
  score?: number
}

export type ChatInputShortcut =
  | 'Enter'
  | 'Shift+Enter'
  | 'Mod+Enter'
  | 'Ctrl+Enter'
  | 'Meta+Enter'
  | 'Alt+Enter'
  | 'Mod+Shift+Enter'
  | 'Ctrl+Shift+Enter'
  | 'Meta+Shift+Enter'
  | 'Alt+Shift+Enter'
  | 'Mod+/'
  | 'Ctrl+/'
  | 'Meta+/'
  | 'Mod+H'
  | 'Ctrl+H'
  | 'Meta+H'

export type ChatInputShortcutList = ChatInputShortcut | readonly ChatInputShortcut[]

export type ChatInputShortcutAction = 'send' | 'wrap' | 'openPrompt' | 'openHistory'

export type ResolvedChatInputShortcuts = Record<ChatInputShortcutAction, ChatInputShortcut[]>

/**
 * 各动作的按键绑定
 *
 * 每个字段三档语义：不填取默认值，空数组是**显式解绑**（该动作不绑任何键），
 * 其余按给定列表去重后使用
 */
export interface ChatInputShortcuts {
  /**
   * 发送消息的快捷键；传 `[]` 解绑（表单类输入常用，配合 `wrap: ['Enter']` 让回车换行）
   *
   * @default 'Enter'
   */
  send?: ChatInputShortcutList

  /**
   * 插入换行的快捷键
   *
   * @default 'Shift+Enter'
   */
  wrap?: ChatInputShortcutList

  /**
   * 打开提示词模板面板的快捷键
   *
   * @default 'Mod+/'
   */
  openPrompt?: ChatInputShortcutList

  /**
   * 打开输入历史面板的快捷键
   *
   * @default 'Mod+H'
   */
  openHistory?: ChatInputShortcutList
}

export type ChatInputShortcutEvent = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

export type MaybePromise<T> = T | Promise<T>

export interface ChatInputPromptTemplatesAdapter {
  /**
   * 加载提示词模板列表
   */
  load?: () => MaybePromise<PromptTemplate[]>

  /**
   * 记录模板使用次数
   */
  touch?: (id: string) => MaybePromise<void>
}

export interface ChatInputHistoryAdapter {
  /**
   * 搜索或加载输入历史
   */
  search: (query: string) => MaybePromise<InputHistory[]>

  /**
   * 保存一条输入历史
   */
  save?: (content: string) => MaybePromise<InputHistory | void>

  /**
   * 删除一条输入历史
   */
  remove?: (id: string) => MaybePromise<void>

  /**
   * 清空输入历史
   */
  clear?: () => MaybePromise<void>
}

export interface ChatInputAutocompleteAdapter {
  /**
   * 根据当前输入获取补全项
   */
  search: (query: string, context: ChatInputAutocompleteContext) => MaybePromise<AutoCompleteSuggestion[]>
}

export interface ChatInputAutocompleteContext {
  templates: PromptTemplate[]
  histories: InputHistory[]
}

export interface ChatInputPromptTemplatesFeature {
  /**
   * 是否启用提示词模板
   *
   * @default false
   */
  enabled?: boolean

  /**
   * 外部受控模板列表
   */
  templates?: PromptTemplate[]

  /**
   * 是否混入内置默认模板
   *
   * @default true
   */
  includeDefaults?: boolean

  /**
   * 外部存储适配器
   */
  adapter?: ChatInputPromptTemplatesAdapter
}

export interface ChatInputHistoryFeature {
  /**
   * 是否启用输入历史
   *
   * @default false
   */
  enabled?: boolean

  /**
   * 外部受控历史列表
   */
  items?: InputHistory[]

  /**
   * 历史最大保留数量
   *
   * @default 50
   */
  maxCount?: number

  /**
   * 外部存储适配器
   */
  adapter?: ChatInputHistoryAdapter
}

export interface ChatInputAutocompleteFeature {
  /**
   * 是否启用自动补全
   *
   * @default false
   */
  enabled?: boolean

  /**
   * 外部补全适配器
   */
  adapter?: ChatInputAutocompleteAdapter
}

export interface ChatInputFeatures {
  /**
   * 提示词模板功能
   *
   * @default false
   */
  promptTemplates?: boolean | ChatInputPromptTemplatesFeature

  /**
   * 输入历史功能
   *
   * @default false
   */
  history?: boolean | ChatInputHistoryFeature

  /**
   * 自动补全功能
   *
   * @default false
   */
  autocomplete?: boolean | ChatInputAutocompleteFeature
}

export interface ResolvedChatInputFeatures {
  promptTemplates:
    & Required<Pick<ChatInputPromptTemplatesFeature, 'enabled' | 'includeDefaults'>>
    & Omit<ChatInputPromptTemplatesFeature, 'enabled' | 'includeDefaults'>
  history: Required<Pick<ChatInputHistoryFeature, 'enabled' | 'maxCount'>> & Omit<ChatInputHistoryFeature, 'enabled' | 'maxCount'>
  autocomplete: Required<Pick<ChatInputAutocompleteFeature, 'enabled'>> & Omit<ChatInputAutocompleteFeature, 'enabled'>
}

/**
 * 语音录制的结果
 */
export interface VoiceRecordingResult {
  /**
   * 录制生成的音频链接
   */
  audioUrl: string
  /**
   * 录制生成的音频 Blob 数据
   */
  audioBlob: Blob
  /**
   * 录制过程中产生的原始数据块
   */
  chunks: Blob[]
}

/**
 * 文本插入控制器
 * 提供给外部回调使用，用于控制文本插入行为
 */
export interface TextInsertController {
  /**
   * 当前输入框的完整文本
   */
  readonly currentText: string

  /**
   * 开始录音前的文本（用于追加模式）
   */
  readonly textBeforeRecord: string

  /**
   * 插入文本到当前光标位置
   * @param text 要插入的文本
   * @param replaceMode 是否替换模式（默认 false，追加模式）
   */
  insertText: (text: string, replaceMode?: boolean) => void

  /**
   * 替换整个输入框内容
   * @param text 新文本
   */
  replaceText: (text: string) => void

  /**
   * 追加文本到末尾
   * @param text 要追加的文本
   */
  appendText: (text: string) => void
}

/**
 * 外部采集器当前轮次的执行上下文
 *
 * 文本写入方法只在当前轮次仍有效时生效；取消、关闭、卸载或开始新一轮后，
 * `signal` 会变为 aborted，迟到的异步结果不会再覆盖输入框
 */
export interface CustomASRCaptureContext extends TextInsertController {
  /** 当前录音轮次的递增标识 */
  readonly sessionId: number
  /** 当前轮次失效时触发，用于中止网络、转写或其他异步工作 */
  readonly signal: AbortSignal
  /**
   * 上报 `start` 已完成后发生的异步终止错误
   *
   * ChatInput 会忽略过期轮次的错误，并将当前轮次复位到 idle；同步失败仍应直接抛出
   */
  reportError: (error: Error) => void
}

/**
 * 外部采集器取消当前轮次时的执行上下文
 *
 * 取消后的文本控制器仍可用于短暂撤销窗口；`sessionId` 供驱动拒绝错轮清理
 */
export interface CustomASRCaptureCancelContext extends TextInsertController {
  /** 被取消录音轮次的递增标识 */
  readonly sessionId: number
}

/**
 * 自定义 ASR 回调配置
 */
export interface CustomASRCallbacks {
  /**
   * 开始录音回调
   * @param controller 文本插入控制器，可用于获取当前文本状态
   */
  onStartRecord?: (controller: TextInsertController) => void | Promise<void>

  /**
   * 录音结束回调
   * @param audioData 录音数据
   * @param controller 文本插入控制器，可用于插入识别结果
   */
  onEndRecord?: (
    audioData: VoiceRecordingResult,
    controller: TextInsertController,
  ) => void | Promise<void>

  /**
   * 取消录音回调
   *
   * 不传时取消即丢弃音频（默认行为）。传了则本轮已采到的音频会交给宿主处置——
   * 「取消」在有些产品里并不等于「立刻销毁」，例如需要留一个撤销窗口、
   * 用同一段音频重新发起转写而不是让用户重录。音频的去留是宿主的策略，
   * 组件不替它决定
   *
   * 只在 `text` 模式、且本轮真的录到了东西时触发；刚开录就取消（还没有音频）不会调用
   *
   * @param audioData 本轮已采集到的音频
   * @param controller 文本插入控制器，与 {@link CustomASRCallbacks.onEndRecord} 同一份
   */
  onCancelRecord?: (
    audioData: VoiceRecordingResult,
    controller: TextInsertController,
  ) => void

  /**
   * 识别结果更新回调（实时流式返回）
   * @param text 识别到的文本
   * @param controller 文本插入控制器
   */
  onTranscriptUpdate?: (
    text: string,
    controller: TextInsertController,
  ) => void

  /**
   * 错误回调
   */
  onError?: (error: Error) => void
}

/**
 * 文本模式的外部音频采集与转写驱动
 *
 * 传入后由宿主完整接管采集、转写和文本回填，ChatInput 只管理按钮、计时和面板状态
 * 生命周期方法必须幂等；`destroy` 可能在错误、禁用或卸载时重复调用
 */
export interface CustomASRCapture {
  /** 开始一轮采集；失败时应抛错或返回 rejected Promise */
  start: (context: CustomASRCaptureContext) => MaybePromise<void>
  /** 停止采集、释放实时媒体资源并等待最终转写结果 */
  finish: (context: CustomASRCaptureContext) => MaybePromise<void>
  /**
   * 取消当前轮次并释放资源
   *
   * controller 不受已取消轮次约束，可由宿主保留到短暂撤销窗口中回填重放结果
   */
  cancel: (context: CustomASRCaptureCancelContext) => MaybePromise<void>
  /** 释放仍由驱动持有的资源 */
  destroy?: () => MaybePromise<void>
  /** 返回归一化到 0..1 的当前音量，供语音面板绘制波形 */
  getAudioLevel?: () => number
}

/** text 语音模式的 ASR 配置 */
export interface ASRConfig {
  /**
   * 外部实时采集与转写驱动
   *
   * 仅接管 `text` 模式；存在时优先于 `callbacks` 和 `defaultConfig`，
   * callbacks 只保留 `onError` 错误出口
   * @default undefined
   */
  capture?: CustomASRCapture

  /**
   * 使用内建 MediaRecorder 采音后执行的宿主回调
   *
   * 未提供 `onEndRecord` 时，停止后只结束本轮，不会生成转写文本
   * @default undefined
   */
  callbacks?: CustomASRCallbacks

  /**
   * 默认 SpeakToTxt 的配置项（仅在未提供 capture 和 callbacks 时生效）
   * @default undefined
   */
  defaultConfig?: Omit<ConstructorParameters<typeof SpeakToTxt>[0], 'onResult' | 'onEnd'>
}

/**
 * 语音模式类型
 */
export type VoiceMode = 'audio' | 'text'

/**
 * 提交数据载荷
 */
export interface ChatSubmitPayload {
  /**
   * 文本内容
   */
  text?: string
  /**
   * 使用的提示词模板
   */
  template?: PromptTemplate
  /**
   * 图片的 base64 列表
   */
  images?: string[]
  /**
   * 语音录制结果
   */
  voice?: VoiceRecordingResult
}

/**
 * ChatInput 组件属性
 */
export interface ChatInputProps {
  ref?: Ref<HTMLTextAreaElement>
  /** 输入值 */
  value?: string
  /** 占位符文本 */
  placeholder?: string
  /** 是否禁用 */
  disabled?: boolean
  /**
   * 是否禁用文本输入（更精确的输入禁用控制）
   */
  disableInput?: boolean
  /**
   * 是否禁用语音相关功能与控件（更精确的语音禁用控制）
   */
  disableVoice?: boolean
  /** 是否显示加载状态 */
  loading?: boolean
  /**
   * 允许在输入框文本为空时仍可发送
   *
   * 默认 false（文本为空则发送按钮禁用、且内部提交守卫拦截）
   * 当消费方在输入框之外维护可发送内容（如外部图片附件）时置 true，
   * 即可在仅图无文场景放开发送；整条输入栏的 `disabled` 仍始终优先
   */
  allowEmptySubmit?: boolean
  /**
   * 独立的发送禁用：不禁输入、只禁提交（发送按钮置灰 + 内部提交守卫拦截 Enter）
   *
   * 用于「有内容但暂时不可发」的场景，如外部附件仍在异步上传；
   * 与 `disabled`（整条输入栏禁用）和 `allowEmptySubmit`（空文本能否发）正交
   */
  disableSubmit?: boolean
  /**
   * 快捷键动作映射
   *
   * @default { send: 'Enter', wrap: 'Shift+Enter' }
   */
  shortcuts?: ChatInputShortcuts
  /**
   * 可选能力配置。提示词、历史、补全默认关闭，适合由业务侧接管存储与搜索
   *
   * @default undefined
   */
  features?: ChatInputFeatures
  /** 是否启用快捷键提示 */
  enableHelper?: boolean
  /** 是否显示上传区域 */
  enableUploader?: boolean
  /**
   * 输入区顶部插槽，用于放置与输入框同属一个面板的上下文内容
   *
   * @default undefined
   */
  topContent?: ReactNode
  /**
   * 自定义底部操作栏的编排
   *
   * 不传时使用组件默认布局；传入时由你决定按钮的顺序与分组
   * `ctx` 里的零件都是**引用稳定的组件**，统一用 `<X />` 摆放，可传 `className`
   * 等属性覆盖样式；自定义动作（如截图）用 `ctx.IconButton`
   *
   * @example
   * renderActions={({ UploaderButton, VoiceControl, SendButton, IconButton }) => (
   *   <>
   *     <div className="flex items-center gap-2">
   *       <UploaderButton icon={<Image size={18} />} />
   *       <IconButton icon={<Scan size={18} />} label="截图" onClick={onShot} />
   *     </div>
   *     <div className="flex items-center gap-2"><VoiceControl /><SendButton /></div>
   *   </>
   * )}
   */
  renderActions?: (ctx: BottomBarRenderContext) => ReactNode
  /**
   * 自定义渲染语音录制面板（传入则完全接管面板渲染，据 ctx 自绘）
   *
   * 用于复用宿主自有的语音识别 UI（如端外长按 fn 的「Recognizing + 波形 + Stop」样式），
   * 不传则使用内置 {@link VoiceRecorderPanel} 默认面板
   */
  renderVoicePanel?: (ctx: VoiceRecorderPanelRenderContext) => ReactNode
  /**
   * 自定义渲染底部语音触发按钮
   *
   * 只接管按钮本身，不改变录音状态机与语音面板
   * 返回 `null` 可显式隐藏按钮；返回 `undefined` 时使用默认按钮
   */
  renderVoiceControl?: (ctx: VoiceControlRenderContext) => ReactNode
  /**
   * 是否根据内容换行自动调整输入框高度
   * - 启用时输入框从 `minRows` 行起步，随内容增高，超过 `maxRows` 行后内部出现滚动条
   * - 关闭时维持固定高度（可通过 `className` 传入高度类覆盖）
   * @default true
   */
  autoResize?: boolean
  /**
   * 自动高度时的最小行数，仅在 `autoResize` 为 true 时生效
   * @default 1
   */
  minRows?: number
  /**
   * 自动高度时的最大行数，超出后输入框内部出现滚动条，仅在 `autoResize` 为 true 时生效
   * @default 8
   */
  maxRows?: number
  /**
   * 文本最大字符数，超出后不再输入(透传给 Textarea,原生 maxLength 与受控截断双保险)
   */
  maxLength?: number
  /**
   * 是否显示字符计数器(透传给 Textarea)
   * @default false
   */
  showCount?: boolean
  /**
   * 计数器显示门槛:字数达到该值后才开始显示,需配合 `showCount` 使用,不传则常显
   */
  counterFrom?: number
  /** 见 {@link TextareaProps.counterPosition},计数器停靠边 */
  counterPosition?: 'left' | 'right'
  /** 见 {@link TextareaProps.counterFormat},自定义计数器文本 */
  counterFormat?: (current: number, max?: number) => React.ReactNode
  /** 见 {@link TextareaProps.counterColor},覆盖计数器默认颜色 */
  counterColor?: TextareaCounterColor
  /** 见 {@link TextareaProps.counterClassName},覆盖计数器默认停靠位置与配色 */
  counterClassName?: string
  /** 自定义样式类名 */
  className?: string
  containerClassName?: string
  /**
   * 根容器 Motion 配置
   *
   * 传入对象时会与默认值浅合并，可只覆盖需要调整的字段
   * @default undefined
   */
  motionConfig?: ChatInputMotionConfig
  /** 自定义样式 */
  style?: React.CSSProperties

  /** 事件回调 */
  onChange?: (value: string) => void
  /**
   * 提交回调；返回 `false` 表示本次提交被拒绝（如离线），组件不清空文本 / 图片、不记入历史，内容原样保留
   * 其余返回值（含 `undefined`）视为已受理，提交后照常清空
   */
  onSubmit?: (data: ChatSubmitPayload) => void | false
  onTemplateSelect?: (template: PromptTemplate) => void
  onHistorySelect?: (history: InputHistory) => void
  onFocus?: () => void
  onBlur?: () => void

  /**
   * 已上传图片列表（data URL），与 `value` 同一套受控 / 非受控语义
   *
   * - 传入即受控：新增、移除、提交后清空都只通过 `onFilesChange` 回传完整新列表，组件不持有
   * - 不传则组件内部持有，提交后自动清空，图片经 `onSubmit` 的 `images` 交出
   */
  uploadedFiles?: string[]
  /**
   * 图片列表变更（完整新列表，非增量）
   *
   * 与 `onChange` 对文本的语义一致：新增、移除、提交后清空都会触发
   */
  onFilesChange?: (files: string[]) => void
  /**
   * 接受的文件类型，透传给内部 Uploader
   * @default 'image/*'
   */
  accept?: string
  /** 最大上传图片数量，超出弹出提示 */
  maxCount?: number
  /** 单张图片最大体积（字节），超出弹出提示 */
  maxSize?: number
  /** 图片最大像素（宽高），超出弹出提示 */
  maxPixels?: { width: number; height: number }

  /**
   * 是否启用语音录制功能
   * @default false
   */
  enableVoiceRecorder?: boolean
  /**
   * 是否渲染底部控制栏
   *
   * 关掉后整行消失（含发送、语音等所有按钮）。表单里的多行输入不需要发送按钮，
   * 而这行是固定高度，留着就是一条空白；关掉后语音控件由宿主自己安排位置
   *
   * @default true
   */
  enableBottomBar?: boolean
  /**
   * 底部控制栏的类名，经 tailwind-merge 叠在内置样式（`flex h-10 w-full px-3 pb-2`）之后
   *
   * 配合根区域的 `className="flex-row"`，可把控制栏挪到文本域右侧，做成单行输入
   */
  bottomBarClassName?: string
  /**
   * 文本域自身的类名，叠在内置样式之后
   *
   * 内置默认为 `px-4 text-sm`
   * 而 `className` 只作用于输入区容器、够不到文本域
   */
  inputClassName?: string
  /**
   * 文本域外层容器的类名，叠在内置样式之后
   *
   * 内置带 `bg-background/90` 底色，放进有自己底色的卡片里会露出一块不同的背景，
   * 传 `bg-transparent` 即可
   */
  inputContainerClassName?: string
  /**
   * 透传到内部 textarea 的 `data-testid`，便于自动化测试定位
   */
  inputTestId?: string
  /**
   * 语音模式切换回调
   */
  onVoiceModeChange?: (mode: VoiceMode) => void
  /**
   * 可用的语音模式选项
   * 如果不提供，默认显示所有选项 ['audio', 'text']
   * 组件内部会自动使用第一个可用选项作为初始模式
   * @default ['audio', 'text']
   */
  voiceModes?: VoiceMode[]
  /**
   * 语音录制完成的回调
   */
  onVoiceRecordingFinish?: (recording: VoiceRecordingResult) => void
  /**
   * 语音录制流程错误回调
   */
  onVoiceRecorderError?: (error: Error) => void
  /**
   * 音频数据变化回调
   * 当音频数据发生变化时（录制完成、清除等）会调用此回调通知调用者
   * @param audioData 当前的音频数据，如果为 null 表示已清除
   */
  onAudioDataChange?: (audioData: VoiceRecordingResult | null) => void
  /**
   * ASR 配置选项
   * - 如果提供 callbacks，使用自定义 ASR 回调
   * - 如果不提供，使用默认的 SpeakToTxt（使用 asrConfig.defaultConfig）
   */
  asrConfig?: ASRConfig

  /**
   * 语音提交回调
   * 当用户在 VoiceRecorderPanel 中点击提交按钮时调用
   * 不同于 onSubmit（输入框发送按钮），这个专门处理语音数据的提交
   */
  onVoiceSubmit?: (voice: VoiceRecordingResult) => void
  /**
   * 取得语音录制的命令式句柄，用于外部事件驱动录制
   *
   * 与 `ref`（指向 textarea）互不影响
   */
  voiceControllerRef?: Ref<ChatInputVoiceController>
  /**
   * 语音状态变化时回调
   *
   * 宿主把语音控件画在组件外（如 `renderActions`）时靠它切换自己的界面
   */
  onVoiceStatusChange?: (status: VoiceControlStatus) => void
}

/** 内置底部动作的统一渲染属性 */
export interface BottomBarActionProps {
  /** 追加或覆盖动作样式 */
  className?: string
  /** 替换默认图标 */
  icon?: ReactNode
  /** 透传到动作按钮的 `data-testid`，便于自动化测试定位 */
  'data-testid'?: string
}

/**
 * `ctx.IconButton` 的属性：统一风格的图标按钮外壳
 * 用于在 `renderActions` 中接入自定义动作（如截图），免去手抄样式类
 */
export interface BottomBarIconButtonProps extends Omit<BottomBarActionProps, 'icon'> {
  /** 悬浮提示文案，传了才包裹 Tooltip */
  label?: string
  /** 是否处于激活态（高亮） */
  active?: boolean
  /** 是否禁用 */
  disabled?: boolean
  /** 点击回调 */
  onClick?: () => void
  /** 图标内容 */
  icon: ReactNode
}

export type ChatInputAreaProps = {
  value: string
  textareaRef: Ref<HTMLTextAreaElement>
  disabled?: boolean
  placeholder?: string
  /** 是否根据内容自动调整高度 */
  autoResize?: boolean
  /** 自动高度时的最小行数 */
  minRows?: number
  /** 自动高度时的最大行数，超出后内部滚动 */
  maxRows?: number
  /** 见 {@link ChatInputProps.maxLength} */
  maxLength?: number
  /** 见 {@link ChatInputProps.showCount} */
  showCount?: boolean
  /** 见 {@link ChatInputProps.counterFrom} */
  counterFrom?: number
  /** 见 {@link ChatInputProps.counterPosition} */
  counterPosition?: 'left' | 'right'
  /** 见 {@link ChatInputProps.counterFormat} */
  counterFormat?: (current: number, max?: number) => React.ReactNode
  /** 见 {@link ChatInputProps.counterColor} */
  counterColor?: TextareaCounterColor
  /** 见 {@link ChatInputProps.counterClassName} */
  counterClassName?: string
  onChange: (value: string) => void
  onFocus?: () => void
  onBlur?: () => void
  onPressEnter: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void
  /** 见 {@link ChatInputProps.inputClassName} */
  inputClassName?: string
  /** 见 {@link ChatInputProps.inputContainerClassName} */
  inputContainerClassName?: string
  /** 见 {@link ChatInputProps.inputTestId} */
  inputTestId?: string
}

export type VoiceControlStatus = 'idle' | 'recording' | 'processing' | 'review'

/**
 * 语音录制的命令式句柄，经 {@link ChatInputProps.voiceControllerRef} 取得
 *
 * 给「录制由外部事件驱动」的场景用：全局快捷键、主进程指令、语音会话管理器等
 * 三个动作都走组件内部同一套流程，不会绕开面板状态或 ASR 回调
 */
export type ChatInputVoiceController = {
  /** 当前语音状态 */
  getStatus: () => VoiceControlStatus
  /** 开始本轮录制；非空闲态时无操作 */
  start: () => Promise<void>
  /** 结束采集并进入转写；非采集态时无操作 */
  stop: () => Promise<void>
  /** 取消本轮并关闭面板，音频不转写 */
  cancel: () => Promise<void>
}

export type VoiceControlButtonProps = BottomBarActionProps & {
  status: VoiceControlStatus
  disabled?: boolean
  /** 录音时长文案，例如 `00:12` */
  durationLabel?: string
  /** 语音流程错误；默认按钮会截断显示，并在悬浮提示中展示全文 */
  errorMessage?: string
  onClick: () => void
  voiceMode: VoiceMode
  onVoiceModeChange: (mode: VoiceMode) => void
  /**
   * 可用的语音模式选项
   * 如果不提供，默认显示所有选项 ['audio', 'text']
   * @default ['audio', 'text']
   */
  availableModes?: VoiceMode[]
}

export type VoiceControlRenderContext = {
  /** 语音面板是否正在显示 */
  panelVisible: boolean
  /** 已包含当前状态、行为和底栏覆盖项的完整属性 */
  props: VoiceControlButtonProps
  /** 默认语音按钮，可直接展开 props 后局部覆盖 */
  DefaultVoiceControl: ComponentType<VoiceControlButtonProps>
}

export interface AutoCompletePanelProps {
  /** 是否显示 */
  visible: boolean
  /** 建议列表 */
  suggestions: AutoCompleteSuggestion[]
  /** 选中的索引 */
  selectedIndex: number
  /** 是否加载中 */
  loading?: boolean
  /** 自定义样式类名 */
  className?: string
  /** 关联的输入元素，用于获取光标位置 */
  inputElement?: HTMLInputElement | HTMLTextAreaElement | null
  /** 是否启用光标跟随定位 */
  followCursor?: boolean

  /** 事件回调 */
  onSuggestionSelect: (suggestion: AutoCompleteSuggestion) => void
  onClose: () => void
  onSelectionChange?: (index: number) => void
}

export interface HistoryPanelProps {
  /** 是否显示 */
  visible: boolean
  /** 是否正在加载历史记录 */
  loading?: boolean
  /** 高亮的索引 */
  highlightedIndex: number
  /** 历史记录列表 */
  histories: InputHistory[]
  /** 自定义样式类名 */
  className?: string

  /** 事件回调 */
  onHistorySelect: (history: InputHistory) => void
  onHistoryDelete: (id: string) => void
  onClearAll: () => void
  onClose: () => void
  onHighlightChange: (index: number) => void
}

export interface PromptPanelProps {
  /** 是否显示 */
  visible: boolean
  /** 是否正在加载提示词模板 */
  loading?: boolean
  /** 选中的分类 */
  selectedCategory?: PromptCategory
  /** 高亮的索引 */
  highlightedIndex: number
  /** 提示词模板列表 */
  templates: PromptTemplate[]
  /** 分类配置 */
  categories: PromptCategoryConfig[]
  /** 自定义样式类名 */
  className?: string

  /** 事件回调 */
  onTemplateSelect: (template: PromptTemplate) => void
  onCategorySelect: (category?: PromptCategory) => void
  onClose: () => void
  onHighlightChange: (index: number) => void
}

export type BottomBarProps = {
  enablePromptTemplates: boolean
  enableHistory: boolean
  enableUploader: boolean
  enableHelper: boolean
  loading: boolean
  disabled: boolean
  actualValue: string
  /** 允许文本为空时仍可发送（消费方有外部可发送内容，如图片附件） */
  allowEmptySubmit: boolean
  /** 独立的发送禁用（不禁输入，仅禁发送按钮与提交守卫） */
  disableSubmit: boolean
  shortcuts: ResolvedChatInputShortcuts
  showPromptPanel: boolean
  showHistoryPanel: boolean
  textareaRef: RefObject<HTMLTextAreaElement | null>
  chatInputAreaRef: RefObject<HTMLDivElement | null>
  /** 追加图片（`File` 列表，组件内部转成 data URL 后并入 `uploadedFiles`） */
  addFiles: (files: File[]) => void
  /** 按索引移除已上传图片 */
  removeFile: (index: number) => void
  onSubmit: () => void
  onShowPromptPanelToggle: () => void
  onShowHistoryPanelToggle: () => void
  /** 触发文件选择（上传由上层单实例 Uploader 接管，此处仅触发） */
  onUploaderClick: () => void
  voiceControl?: (props: BottomBarActionProps) => ReactNode
  /** 见 {@link ChatInputProps.bottomBarClassName} */
  className?: string
  /** 自定义底部操作栏编排；不传则用默认布局 */
  renderActions?: (ctx: BottomBarRenderContext) => ReactNode
}

/**
 * `renderActions` 的渲染上下文
 *
 * 组件负责「零件」（已接好行为与样式），消费方负责「编排」（顺序与分组）
 * 所有零件都是**引用稳定的组件**，统一通过 `icon` 替换图标、通过 `className` 覆盖样式；
 * 需要更底层控制时再用 `refs` / `state` / `actions`
 */
export interface BottomBarRenderContext {
  /** 语音控件（未启用语音录制时渲染 null） */
  VoiceControl: ComponentType<BottomBarActionProps>
  /** 发送按钮 */
  SendButton: ComponentType<BottomBarActionProps>
  /** 上传按钮，已接入内部粘贴 / 拖拽 */
  UploaderButton: ComponentType<BottomBarActionProps>
  /** 提示词模板按钮 */
  PromptButton: ComponentType<BottomBarActionProps>
  /** 输入历史按钮 */
  HistoryButton: ComponentType<BottomBarActionProps>
  /** 快捷键帮助按钮 */
  HelperButton: ComponentType<BottomBarActionProps>
  /** 统一风格的图标按钮外壳，便于接入自定义动作（如截图） */
  IconButton: ComponentType<BottomBarIconButtonProps>
  /** 组件默认的底部栏内容（按 enable* 开关渲染），便于在其基础上微调 */
  DefaultActions: ComponentType
  /** 内部 ref，自定义按钮可借此接入输入框 / 拖拽区 */
  refs: {
    textareaRef: RefObject<HTMLTextAreaElement | null>
    chatInputAreaRef: RefObject<HTMLDivElement | null>
  }
  /** 当前输入状态 */
  state: {
    actualValue: string
    loading: boolean
    disabled: boolean
    showPromptPanel: boolean
    showHistoryPanel: boolean
  }
  /** 常用动作 */
  actions: {
    /** 发送当前内容 */
    submit: () => void
    /** 切换提示词面板 */
    togglePrompt: () => void
    /** 切换历史面板 */
    toggleHistory: () => void
    /** 追加图片（`File` 列表，组件内部转成 data URL 后并入 `uploadedFiles`） */
    addFiles: (files: File[]) => void
    /** 按索引移除已上传图片 */
    removeFile: (index: number) => void
  }
}

/**
 * ChatInput 根容器 Motion 配置
 */
export interface ChatInputMotionConfig {
  /**
   * 初始状态
   *
   * @default { opacity: 0, y: 20 }
   */
  initial?: TargetAndTransition
  /**
   * 进入后的状态
   *
   * @default { opacity: 1, y: 0 }
   */
  animate?: TargetAndTransition
  /**
   * 退出状态
   *
   * @default { opacity: 0, y: -20 }
   */
  exit?: TargetAndTransition
  /**
   * 动画过渡配置
   *
   * @default { duration: 0.3 }
   */
  transition?: Transition
}

export type BottomBarContextValue = {
  t: (key: string, options?: Record<string, unknown>) => string
  enablePromptTemplates: boolean
  enableHistory: boolean
  enableUploader: boolean
  enableHelper: boolean
  loading: boolean
  disabled: boolean
  actualValue: string
  allowEmptySubmit: boolean
  /** 独立的发送禁用（见 {@link ChatInputProps.disableSubmit}） */
  disableSubmit: boolean
  shortcuts: ResolvedChatInputShortcuts
  showPromptPanel: boolean
  showHistoryPanel: boolean
  voiceControl?: (props: BottomBarActionProps) => ReactNode
  textareaRef: RefObject<HTMLTextAreaElement | null>
  chatInputAreaRef: RefObject<HTMLDivElement | null>
  /** 追加图片（`File` 列表，组件内部转成 data URL 后并入 `uploadedFiles`） */
  addFiles: (files: File[]) => void
  /** 按索引移除已上传图片 */
  removeFile: (index: number) => void
  onSubmit: () => void
  onShowPromptPanelToggle: () => void
  onShowHistoryPanelToggle: () => void
  onUploaderClick: () => void
}

export type InteractionHandlerOptions = {
  /** 外部属性 */
  loading: ChatInputProps['loading']
  disabled: ChatInputProps['disabled']
  allowEmptySubmit: ChatInputProps['allowEmptySubmit']
  disableSubmit: ChatInputProps['disableSubmit']
  enableHistory: boolean
  enableAutoComplete: boolean
  onSubmit: ChatInputProps['onSubmit']
  onTemplateSelect: ChatInputProps['onTemplateSelect']
  onHistorySelect: ChatInputProps['onHistorySelect']

  /** 值管理器 */
  actualValue: string
  handleChangeVal: (val: string) => void
  /** 图片列表值管理器，提交后与文本一同清空 */
  handleChangeFiles: (files: string[]) => void

  /** 面板管理器 */
  setShowPromptPanel: (show: boolean) => void
  setShowHistoryPanel: (show: boolean) => void
  setShowAutoComplete: (show: boolean) => void
  closeAllPanels: () => void

  /** 引用 */
  textareaRef: RefObject<HTMLTextAreaElement | null>

  /** 自定义 hooks */
  promptTemplatesHook: {
    incrementUsage: (id: string) => void
  }
  inputHistoryHook: {
    addHistory: (content: string, templateId?: string) => void
  }
  autoCompleteHook: {
    generateSuggestions: (query: string) => void | Promise<void>
    clearSuggestions: () => void
  }
}

export type UseChatInputEnterKeyOptions = {
  textareaRef: RefObject<HTMLTextAreaElement | null>
  value: string
  shortcuts: ResolvedChatInputShortcuts
  autoCompleteVisible: boolean
  selectedSuggestion: AutoCompleteSuggestion | null
  onChange: (value: string) => void
  onSubmit: () => void
  onAutoCompleteSelect: (suggestion: AutoCompleteSuggestion) => void
}

export type UseAutoCompleteOptions = {
  templates: PromptTemplate[]
  histories: InputHistory[]
  enabled?: boolean
  adapter?: ChatInputAutocompleteAdapter
}

export type UseInputHistoryOptions = {
  enabled?: boolean
  maxCount?: number
  items?: InputHistory[]
  adapter?: ChatInputHistoryAdapter
}

export type UsePromptTemplatesOptions = {
  enabled?: boolean
  templates?: PromptTemplate[]
  includeDefaults?: boolean
  adapter?: ChatInputPromptTemplatesAdapter
}

export type UseVoiceRecorderOptions = {
  /**
   * 是否启用语音录制功能
   * @default false
   */
  enableVoiceRecorder?: boolean
  /**
   * 语音录制完成回调
   */
  onVoiceRecordingFinish?: (recording: VoiceRecordingResult) => void
  /**
   * 语音录制错误回调
   */
  onVoiceRecorderError?: (error: Error) => void
  /**
   * 语音转文字结果回调
   */
  onTranscriptResult?: (text: string) => void
  /**
   * 音频数据变化回调
   * 当音频数据发生变化时（录制完成、清除等）会调用此回调通知调用者
   */
  onAudioDataChange?: (audioData: VoiceRecordingResult | null) => void
  /**
   * 可用的语音模式选项
   * 如果不提供，默认显示所有选项 ['audio', 'text']
   * 组件内部会自动使用第一个可用选项作为初始模式
   */
  voiceModes?: VoiceMode[]
  /**
   * 语音模式切换回调
   */
  onVoiceModeChange?: (mode: VoiceMode) => void
  /**
   * 语音状态迁移回调；与内部状态更新在同一生命周期事件中同步触发
   */
  onVoiceStatusChange?: (status: VoiceControlStatus) => void
  /**
   * ASR 配置选项
   * - 如果提供 callbacks，使用回调模式
   * - 如果不提供，使用默认的 SpeakToTxt（使用 defaultConfig）
   */
  asrConfig?: ASRConfig
  /**
   * 当前输入框的值（用于 TextInsertController）
   */
  actualValue?: string
  /**
   * 更新输入框值的函数（用于 TextInsertController）
   */
  handleChangeVal?: (value: string) => void
  /**
   * 录音前的文本引用（用于 TextInsertController）
   */
  textBeforeRecordRef?: RefObject<string>
}

export type UseShortcutActionsOptions = {
  shortcuts: ResolvedChatInputShortcuts
  promptEnabled: boolean
  historyEnabled: boolean
  disabled: boolean
  target: HTMLElement | null
  openPrompt: () => void
  openHistory: () => void
}
