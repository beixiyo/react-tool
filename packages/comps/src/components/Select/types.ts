import type { ReactNode } from 'react'
import type { DropdownMotion } from '../Animate/types'
import type { SizeTransitionTag } from '../SizeTransition'

export interface Option {
  value: string
  label: ReactNode
  icon?: ReactNode
  disabled?: boolean
  children?: Option[]
}

/** 选项细粒度类名（SelectOption 组件用） */
export interface SelectOptionClassNames {
  className?: string
  contentClassName?: string
  labelClassName?: string
  checkIconClassName?: string
  chevronIconClassName?: string
}

/** 上层传入的选项类名（Select 透传时带 option 前缀） */
export type SelectOptionClassNamesFromParent = {
  [K in keyof SelectOptionClassNames as `option${Capitalize<string & K>}`]?: SelectOptionClassNames[K]
}

export interface SelectOptionProps extends SelectOptionClassNames {
  option: Option
  id?: string
  selected: boolean
  highlighted?: boolean
  onClick: (value: string) => void
  onMouseEnter?: () => void
  renderExtra?: (option: Option) => ReactNode
}

export interface SelectProps<T extends string | string[] = string, Tag extends SizeTransitionTag = 'div'> extends SelectOptionClassNamesFromParent {
  options: Option[]
  value?: T
  defaultValue?: T
  onClick?: () => void
  onChange?: (value: T) => void
  /** 面板打开期间点击触发器与面板之外的区域时触发；关闭状态下不触发 */
  onClickOutside?: () => void
  /** 面板打开状态（受控）；传入后仅通过 `onOpenChange` 请求变更 */
  open?: boolean
  /**
   * 面板初始打开状态（非受控）
   * @default false
   */
  defaultOpen?: boolean
  /** 面板打开状态变化时触发，受控与非受控模式都会触发 */
  onOpenChange?: (open: boolean) => void
  /**
   * 字段标签，渲染在触发器上方，并通过 `aria-labelledby` 作为触发器的无障碍名称
   * 需要自行布局标签时不传此项，改用 {@link SelectProps['aria-labelledby']} 指向已有元素
   */
  label?: ReactNode
  /** 标签类名 */
  labelClassName?: string
  /** 触发器的无障碍名称；无可见标签时使用 */
  'aria-label'?: string
  /** 作为触发器无障碍名称的元素 id，优先于 {@link SelectProps.label} 自动生成的关联 */
  'aria-labelledby'?: string
  /**
   * 未选择时的占位文案
   * @default 随 I18nProvider 语言切换；无 Provider 时为 'Select option'
   */
  placeholder?: string
  placeholderIcon?: ReactNode
  /**
   * 默认 trigger 有值时是否在 hover 状态下以清除按钮替换下拉箭头
   *
   * 仅在非 editable 模式下生效
   * @default false
   */
  clearable?: boolean | SelectClearableConfig
  /** 用户通过清除按钮移除当前选择后触发 */
  onClear?: () => void
  /**
   * trigger 左侧常驻前缀图标，无论是否已选中都显示
   * 区别于 {@link SelectProps.placeholderIcon}（仅占位态显示）与 {@link Option.icon}（仅下拉选项显示）
   */
  prefixIcon?: ReactNode

  disabled?: boolean
  showDownArrow?: boolean
  rotate?: boolean
  loading?: boolean
  showEmpty?: boolean
  multiple?: boolean
  maxSelect?: number
  searchable?: boolean
  required?: boolean

  /**
   * 下拉面板是否显示边框（不影响 trigger，trigger 默认无边框，可用 className 自定义）
   * @default light: false, dark: true
   */
  bordered?: boolean
  /**
   * 下拉面板是否显示阴影（不影响 trigger，trigger 默认无阴影，可用 className 自定义）
   * @default light: true, dark: false
   */
  shadowed?: boolean
  /**
   * 启用 combobox 模式：trigger 变为 input，支持手填自定义值 + 下拉选择
   * - 仅对 single select（非 multiple）生效
   * - blur / Enter 提交当前文本（可以是选项外的任意值）
   * - Escape 回退至上次提交的值
   * @default false
   */
  editable?: boolean
  className?: string
  placeholderClassName?: string
  /** editable 模式下 input 元素的额外类名 */
  editableInputClassName?: string
  /**
   * 下拉面板的额外类名，追加在默认样式之后，可覆盖阴影、圆角等默认外观
   * 级联与非级联模式均生效；不影响 trigger（trigger 用 {@link SelectProps.className}）
   */
  dropdownClassName?: string
  /** 动画外壳的标签、样式和 Motion 配置；false 为即时开关 */
  dropdownMotion?: DropdownMotion<Tag>
  /**
   * 自定义下拉框固定高度（非级联模式下为固定高度，选项较少时会留白）
   * 不传时按 `dropdownMaxHeight` 自适应内容高度
   */
  dropdownHeight?: number
  /**
   * 下拉框最大高度。高度随内容自适应，超出才滚动；优先级高于 `dropdownHeight`
   * @default 200
   */
  dropdownMaxHeight?: number

  /** searchable 模式下搜索词变化时触发 */
  onSearch?: (query: string) => void
  /** 在每个选项右侧渲染额外内容（如编辑/删除按钮），不影响 trigger 显示 */
  renderOptionExtra?: (option: Option) => ReactNode
  /**
   * 自定义 trigger 的值区域；返回 `null` / `undefined` 时回退到默认显示（选中标签或 placeholder）
   *
   * 仅在非 editable、非 loading 时调用。即使 `value` 为空也会调用，
   * 因此可以展示不属于 options 的内容（如自定义输入）
   */
  renderValue?: (ctx: SelectRenderContext) => ReactNode
  /**
   * 在下拉面板的选项列表下方渲染固定内容（不随列表滚动），如「其他」自定义输入
   *
   * 仅非级联模式生效。footer 内的键盘事件不会冒泡到 Select（空格、回车、方向键不会误触选项），
   * Esc 会关闭面板；点击 footer 不会关闭面板
   */
  renderDropdownFooter?: (ctx: SelectRenderContext) => ReactNode
  /**
   * footer 是否跟随选项列表一起滚动（接在最后一个选项之后），而不是固定在面板底部
   * 仅在传入 `renderDropdownFooter` 且非级联模式时生效
   * @default false
   */
  dropdownFooterScroll?: boolean

  /** 表单相关属性 */
  name?: string
  error?: boolean
  errorMessage?: string
}

/** Select 默认 trigger 的清除按钮配置 */
export interface SelectClearableConfig {
  /** 自定义清除图标，默认使用 CloseBtn 的叉号 */
  clearIcon?: ReactNode
}

/** {@link SelectProps.renderValue} 与 {@link SelectProps.renderDropdownFooter} 的上下文 */
export interface SelectRenderContext {
  /** 当前选中的 value 列表，单选时长度 ≤ 1 */
  selectedValues: string[]
  /** 与 `selectedValues` 对应的选项标签 */
  selectedLabels: ReactNode[]
  /** 多选且已达到 `maxSelect` */
  maxReached: boolean
  /** 下拉面板是否展开 */
  isOpen: boolean
  /** 关闭下拉面板 */
  close: () => void
}

/** listbox 的无障碍名称来源，二选一 */
export type ListboxNameProps =
  | { 'aria-labelledby': string; 'aria-label'?: never }
  | { 'aria-label'?: string; 'aria-labelledby'?: never }
