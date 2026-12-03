'use client'

import { useInsertStyle, useTheme, useToggleThemeWithTransition } from 'hooks'
import { AlertCircle, ArrowRight, Bell, Check, Download, LayoutGrid, LayoutList, Loader2, Mail, Menu, Moon, Plus, Save, Sun, ThumbsUp, User } from 'lucide-react'
import { useRef, useState } from 'react'
import { Message } from '../Message'
import { ThemeToggle } from '../ThemeToggle'
import { Button, ButtonGroup, TipButton } from '.'

function App() {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const aRef = useRef<HTMLButtonElement>(null)

  const [theme, setTheme] = useTheme()
  const [viewMode, setViewMode] = useState('grid')
  const [sizeMode, setSizeMode] = useState('md')
  useInsertStyle({
    lightStyleStrOrUrl: new URL('styles/transition/theme.css', import.meta.url).href,
    darkStyleStrOrUrl: new URL('styles/transition/theme.css', import.meta.url).href,
  })
  const toggleTheme = useToggleThemeWithTransition(theme, setTheme)

  return (
    <div className="h-screen overflow-auto bg-background2 p-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <h1 className="mb-8 w-fit text-3xl font-bold">按钮组件展示</h1>
          <ThemeToggle></ThemeToggle>
        </div>

        { /* 辉光按钮 (glow，默认关闭) */ }
        <section className="mb-12">
          <h2 className="mb-4 text-xl font-semibold">辉光按钮 (glow)</h2>
          <div className="flex flex-wrap items-center gap-8 rounded-lg bg-background p-8 shadow-2xs">
            { /* 默认关闭 */ }
            <Button rounded="full" variant="secondary">默认无辉光</Button>

            <Button
              glow
              rounded="full"
              leftIcon={ <Plus size={ 18 } strokeWidth={ 2.2 } /> }
              className="bg-white text-black border-transparent hover:bg-white"
            >
              Ask Acme
            </Button>

            { /* 自定义辉光参数（更强更大更快） */ }
            <Button
              glow
              glowProps={ { gradient: 'conic', spread: 8, blur: 13, intensity: 1, durationMs: 5000 } }
              variant="primary"
              rounded="2xl"
            >
              更强辉光
            </Button>

            { /* 线性辉光：与按钮同尺寸的静态横向渐变（贴近设计稿的窄辉光），色标直接写在 colors 里 */ }
            <Button
              glow
              glowProps={ {
                angle: 89.87,
                colors: [
                  'rgb(255, 161, 19) 10%',
                  'rgb(217, 130, 248) 30%',
                  'rgb(60, 72, 255) 50%',
                  'rgb(217, 130, 248) 70%',
                  'rgb(255, 161, 19) 90%',
                ],
                spread: 0,
                blur: 8,
                /** 0.4 是设计稿在浅色底上的取值；深色底上同样透明度几乎不可见，需提高 */
                intensity: theme === 'dark'
                  ? 1
                  : 0.4,
                bloom: false,
              } }
              rounded="full"
              leftIcon={ <Plus size={ 14 } strokeWidth={ 2.2 } /> }
              className="bg-white text-black border-transparent hover:bg-white"
            >
              线性辉光
            </Button>

            { /* 图标按钮 + 辉光 */ }
            <Button glow iconOnly rounded="full" variant="primary" leftIcon={ <Bell size={ 18 } /> } />

            { /* 静止辉光 */ }
            <Button glow glowProps={ { gradient: 'conic', animated: false } } rounded="full" variant="secondary">
              静止辉光
            </Button>
          </div>
        </section>

        { /* TipButton 提示按钮 */ }
        <section className="mb-12">
          <h2 className="mb-4 text-xl font-semibold">提示按钮 (TipButton)</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">基本用法</h3>
              <div className="flex flex-wrap gap-4">
                <TipButton onClick={ () => Message.info('消息点击') }>
                  <Mail size={ 16 } className="mr-1" />
                  消息
                </TipButton>
                <TipButton>
                  <Bell size={ 16 } className="mr-1" />
                  通知
                </TipButton>
                <TipButton>
                  <User size={ 16 } className="mr-1" />
                  个人中心
                </TipButton>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">光环和徽标设置</h3>
              <div className="flex flex-wrap gap-4">
                <TipButton showPulse showBadge={ false }>
                  仅光环效果
                </TipButton>
                <TipButton showPulse={ false } showBadge>
                  仅红点提示
                </TipButton>
                <TipButton showPulse={ false } showBadge={ false }>
                  无特效
                </TipButton>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">自定义样式</h3>
              <div className="flex flex-wrap gap-4">
                <TipButton variant="red">
                  红色样式
                </TipButton>
                <TipButton variant="green">
                  绿色样式
                </TipButton>
                <TipButton variant="purple">
                  紫色样式
                </TipButton>
              </div>
            </div>
          </div>
        </section>

        { /* 扁平风格按钮 */ }
        <section className="mb-12">
          <h2 className="mb-4 text-xl font-semibold">扁平风格按钮</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">变体</h3>
              <div className="flex flex-wrap gap-3">
                <Button variant="default" ref={ buttonRef }>默认按钮</Button>
                <Button variant="primary">主要按钮</Button>
                <Button variant="secondary">次级按钮</Button>
                <Button variant="success">成功按钮</Button>
                <Button variant="warning">警告按钮</Button>
                <Button variant="danger">危险按钮</Button>
                <Button variant="info">信息按钮</Button>
                <Button variant="link">链接按钮</Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">asChild 示例</h3>
              <div className="flex flex-wrap gap-3">
                <Button variant="primary" asChild ref={ aRef }>
                  <a href="#" className="hover:underline">仪表盘链接</a>
                </Button>
                <Button variant="success" asChild>
                  <a href="#" className="hover:underline">设置链接</a>
                </Button>
                <Button variant="ghost" asChild>
                  <a href="#" className="hover:underline">个人资料</a>
                </Button>
                <Button designStyle="neumorphic" variant="info" asChild>
                  <a href="#" className="hover:underline">帮助中心</a>
                </Button>
                <Button variant="danger" disabled asChild>
                  <a href="#">禁用链接</a>
                </Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">尺寸</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" size="sm">小按钮</Button>
                <Button variant="primary" size="md">中按钮</Button>
                <Button variant="primary" size="lg">大按钮</Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">数字尺寸</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" size={ 24 }>24px</Button>
                <Button variant="primary" size={ 32 }>32px</Button>
                <Button variant="primary" size={ 40 }>40px</Button>
                <Button variant="primary" size={ 48 }>48px</Button>
              </div>
              <p className="mt-3 text-sm text-text2">
                使用数字可以精确控制按钮高度，内边距和字体大小会根据高度自动计算
              </p>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">数字尺寸图标按钮</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" size={ 24 } leftIcon={ <Save size={ 12 } /> }>保存</Button>
                <Button variant="success" size={ 32 } leftIcon={ <Check size={ 16 } /> }>确认</Button>
                <Button variant="info" size={ 40 } leftIcon={ <Mail size={ 20 } /> }>消息</Button>
                <Button variant="warning" size={ 48 } leftIcon={ <Bell size={ 24 } /> }>通知</Button>
                <Button variant="primary" size={ 32 } leftIcon={ <Sun size={ 18 } /> } aria-label="亮色主题" />
                <Button variant="info" size={ 40 } leftIcon={ <Moon size={ 20 } /> } aria-label="暗色主题" />
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">数字尺寸加载状态</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" size={ 32 } loading loadingText="加载中...">
                  加载按钮
                </Button>
                <Button variant="success" size={ 40 } loading leftIcon={ <Save size={ 20 } /> }>
                  保存中
                </Button>
                <Button variant="info" size={ 48 } loading loadingText="处理中...">
                  处理中
                </Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">图标按钮</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" leftIcon={ <Save size={ 16 } /> }>保存</Button>
                <Button variant="success" rightIcon={ <ArrowRight size={ 16 } /> }>下一步</Button>
                <Button variant="default" leftIcon={ <Menu size={ 18 } /> } aria-label="菜单" />
                <Button
                  variant="primary"
                  leftIcon={ <Sun size={ 18 } /> }
                  aria-label="亮色主题"
                  onClick={ toggleTheme }
                />
                <Button
                  variant="info"
                  leftIcon={ <Moon size={ 18 } /> }
                  aria-label="暗色主题"
                  onClick={ toggleTheme }
                />
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">Tooltip 示例</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" tooltip="这是一个提示">带提示的按钮</Button>
                <Button variant="info" tooltip={ { content: '底部提示', placement: 'bottom' } }>对象形式</Button>
                <Button
                  variant="success"
                  tooltip={
                    <span>
                      自定义
                      <strong>ReactNode</strong>
                    </span>
                   }
                >
                  ReactNode 内容
                </Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">状态</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="primary"
                  loadingText="加载中..."
                  loading
                  leftIcon={ <Save size={ 16 } /> }
                >
                  Loading...
                </Button>
                <Button variant="danger" disabled leftIcon={ <AlertCircle size={ 16 } /> }>
                  禁用按钮
                </Button>
                <Button variant="success" leftIcon={ <Check size={ 16 } /> }>
                  完成
                </Button>
              </div>
            </div>
          </div>
        </section>

        { /* 新拟态风格按钮 */ }
        <section className="mb-12 rounded-lg bg-[#e8e8e8] p-12 dark:bg-[#262626]">
          <h2 className="mb-4 text-xl font-semibold">新拟态风格按钮</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-lg p-6 shadow-[5px_5px_10px_#bebebe,-5px_-5px_10px_#ffffff] dark:shadow-[5px_5px_10px_#333,-5px_-5px_10px_#333]">
              <h3 className="mb-4 text-lg font-medium">变体</h3>
              <div className="flex flex-wrap gap-3">
                <Button designStyle="neumorphic" variant="default">默认按钮</Button>
                <Button designStyle="neumorphic" variant="primary">主要按钮</Button>
                <Button designStyle="neumorphic" variant="secondary">次级按钮</Button>
                <Button designStyle="neumorphic" variant="success">成功按钮</Button>
                <Button designStyle="neumorphic" variant="warning">警告按钮</Button>
                <Button designStyle="neumorphic" variant="danger">危险按钮</Button>
                <Button designStyle="neumorphic" variant="link">链接按钮</Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-[5px_5px_10px_#bebebe,-5px_-5px_10px_#ffffff] dark:shadow-[5px_5px_10px_#333,-5px_-5px_10px_#333]">
              <h3 className="mb-4 text-lg font-medium">图标与状态</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  designStyle="neumorphic"
                  variant="primary"
                  leftIcon={ <ThumbsUp size={ 16 } /> }
                >
                  点赞
                </Button>
                <Button
                  designStyle="neumorphic"
                  variant="success"
                  loadingText="保存中..."
                  leftIcon={ <Save size={ 16 } /> }
                >
                  Save
                </Button>
                <Button
                  designStyle="neumorphic"
                  variant="info"
                  leftIcon={ <Moon size={ 18 } /> }
                  aria-label="暗色主题"
                  onClick={ toggleTheme }
                />
                <Button
                  designStyle="neumorphic"
                  disabled
                  variant="danger"
                >
                  禁用
                </Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-[5px_5px_10px_#bebebe,-5px_-5px_10px_#ffffff] dark:shadow-[5px_5px_10px_#333,-5px_-5px_10px_#333]">
              <h3 className="mb-4 text-lg font-medium">数字尺寸</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button designStyle="neumorphic" variant="primary" size={ 28 }>28px</Button>
                <Button designStyle="neumorphic" variant="success" size={ 36 }>36px</Button>
                <Button designStyle="neumorphic" variant="info" size={ 44 }>44px</Button>
                <Button designStyle="neumorphic" variant="warning" size={ 52 }>52px</Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-[5px_5px_10px_#bebebe,-5px_-5px_10px_#ffffff] dark:shadow-[5px_5px_10px_#333,-5px_-5px_10px_#333]">
              <h3 className="mb-4 text-lg font-medium">数字尺寸图标按钮</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  designStyle="neumorphic"
                  variant="primary"
                  size={ 32 }
                  leftIcon={ <ThumbsUp size={ 16 } /> }
                >
                  点赞
                </Button>
                <Button
                  designStyle="neumorphic"
                  variant="success"
                  size={ 40 }
                  leftIcon={ <Save size={ 20 } /> }
                >
                  保存
                </Button>
                <Button
                  designStyle="neumorphic"
                  variant="info"
                  size={ 36 }
                  leftIcon={ <Moon size={ 18 } /> }
                  aria-label="暗色主题"
                  onClick={ toggleTheme }
                />
              </div>
            </div>
          </div>
        </section>

        { /* 幽灵按钮 */ }
        <section className="mb-12">
          <h2 className="mb-4 text-xl font-semibold">其他风格按钮</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">幽灵按钮</h3>
              <div className="flex flex-wrap gap-3">
                <Button variant="ghost">幽灵按钮</Button>
                <Button variant="ghost" size="sm">小号幽灵</Button>
                <Button variant="ghost" size="lg">大号幽灵</Button>
                <Button variant="ghost" disabled>禁用幽灵</Button>
                <Button variant="ghost" loading>加载幽灵</Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">圆角变体</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" rounded="none">无圆角</Button>
                <Button variant="primary" rounded="sm">小圆角</Button>
                <Button variant="primary" rounded="md">中圆角</Button>
                <Button variant="primary" rounded="lg">大圆角</Button>
                <Button variant="primary" rounded="full">完全圆角</Button>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">块级按钮</h3>
              <div className="flex flex-col gap-3">
                <Button variant="primary" block>块级主要按钮</Button>
                <Button
                  variant="success"
                  block
                  leftIcon={ <Loader2 size={ 16 } /> }
                  loading
                  loadingText="加载中..."
                >
                  Submit
                </Button>
                <Button variant="danger" block>块级按钮</Button>
              </div>
            </div>
          </div>
        </section>

        { /* 按钮组 (ButtonGroup) */ }
        <section className="mb-12">
          <h2 className="mb-4 text-xl font-semibold">按钮组 (ButtonGroup)</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">基本用法</h3>
              <div className="flex flex-col gap-4">
                <div>
                  <p className="mb-2 text-sm text-text2">视图模式切换</p>
                  <ButtonGroup active={ viewMode } onChange={ setViewMode }>
                    <Button name="grid" leftIcon={ <LayoutGrid size={ 16 } /> }>
                      网格视图
                    </Button>
                    <Button name="list" leftIcon={ <LayoutList size={ 16 } /> }>
                      列表视图
                    </Button>
                  </ButtonGroup>

                  <ButtonGroup
                    active={ viewMode }
                    onChange={ setViewMode }
                    rounded="lg"
                    className="mt-4 border-none bg-background5"
                  >
                    <Button name="grid" leftIcon={ <LayoutGrid size={ 16 } /> }>
                      网格视图
                    </Button>
                    <Button name="list" leftIcon={ <LayoutList size={ 16 } /> }>
                      列表视图
                    </Button>
                  </ButtonGroup>
                </div>
                <div>
                  <p className="mb-2 text-sm text-text2">
                    当前选中:
                    { viewMode }
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">仅图标模式</h3>
              <div className="flex flex-col gap-4">
                <ButtonGroup active={ viewMode } onChange={ setViewMode }>
                  <Button name="grid" leftIcon={ <LayoutGrid size={ 18 } /> } />
                  <Button name="list" leftIcon={ <LayoutList size={ 18 } /> } />
                </ButtonGroup>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">尺寸选择</h3>
              <div className="flex flex-col gap-4">
                <ButtonGroup active={ sizeMode } onChange={ setSizeMode }>
                  <Button name="sm">小</Button>
                  <Button name="md">中</Button>
                  <Button name="lg">大</Button>
                </ButtonGroup>
                <p className="text-sm text-text2">
                  当前尺寸:
                  { sizeMode }
                </p>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">自定义样式</h3>
              <div className="flex flex-col gap-4">
                <ButtonGroup
                  active={ viewMode }
                  onChange={ setViewMode }
                  className="border-2 border-primary"
                >
                  <Button name="grid" leftIcon={ <LayoutGrid size={ 16 } /> }>
                    网格
                  </Button>
                  <Button name="list" leftIcon={ <LayoutList size={ 16 } /> }>
                    列表
                  </Button>
                </ButtonGroup>
              </div>
            </div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="mb-4 text-xl font-semibold">禁用状态</h2>
          <p className="mb-4 text-sm text-text3">
            禁用观感由 buttonVariants 的 base 统一定义（5% 底色 + 30% 文字），全 variant 共用； 新拟态是唯一例外，自带压透明 + 内阴影
          </p>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">常态 / 禁用对照</h3>
              <div className="flex flex-col gap-3">
                { BUTTON_VARIANTS.map((variant) => (
                  <div key={ variant } className="flex items-center gap-3">
                    <span className="w-20 shrink-0 text-sm text-text3">{ variant }</span>
                    <Button variant={ variant }>常态</Button>
                    <Button variant={ variant } disabled>禁用</Button>
                    <Button variant={ variant } disabled loading>禁用加载</Button>
                  </div>
                )) }
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">新拟态（保留独立禁用观感）</h3>
              <div className="flex flex-col gap-3">
                { BUTTON_VARIANTS.map((variant) => (
                  <div key={ variant } className="flex items-center gap-3">
                    <span className="w-20 shrink-0 text-sm text-text3">{ variant }</span>
                    <Button designStyle="neumorphic" variant={ variant }>常态</Button>
                    <Button designStyle="neumorphic" variant={ variant } disabled>禁用</Button>
                  </div>
                )) }
              </div>
            </div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="mb-4 text-xl font-semibold">文本溢出自动 Tooltip（默认开启）</h2>
          <p className="mb-4 text-sm text-text3">
            overflowTooltip 默认 true：仅在文案实际溢出省略时自动悬停展示完整文本；不破坏 flex / grid 布局，显式 tooltip 优先级更高
          </p>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">默认行为与配置</h3>
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-28 shrink-0 text-xs text-text3">固定宽溢出</span>
                  <Button variant="default" bordered className="w-[172px]">
                    Buscar actualizaciones
                  </Button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-28 shrink-0 text-xs text-text3">带图标溢出</span>
                  <Button variant="primary" leftIcon={ <Download size={ 16 } /> } className="w-[172px]">
                    Rechercher des mises à jour
                  </Button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-28 shrink-0 text-xs text-text3">未溢出不弹</span>
                  <Button variant="default" bordered className="w-[172px]">
                    检查更新
                  </Button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-28 shrink-0 text-xs text-text3">底部方向</span>
                  <Button
                    variant="secondary"
                    overflowTooltip={ { placement: 'bottom' } }
                    className="w-[172px]"
                  >
                    Speaker separation is inaccurate
                  </Button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-28 shrink-0 text-xs text-text3">显式关闭</span>
                  <Button variant="default" bordered overflowTooltip={ false } className="w-[172px]">
                    关闭后即使超长也不再自动弹提示
                  </Button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-28 shrink-0 text-xs text-text3">禁用态溢出</span>
                  <Button variant="default" bordered disabled className="w-[172px]">
                    Las actualizaciones de software solo están disponibles en escritorio
                  </Button>
                </div>
              </div>
            </div>

            <div className="rounded-lg p-6 shadow-2xs">
              <h3 className="mb-4 text-lg font-medium">Flex / Grid 容器布局保真</h3>
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <Button variant="default" bordered className="w-full">
                    Factually incorrect
                  </Button>
                  <Button variant="default" bordered className="w-full">
                    Not relevant to my question
                  </Button>
                  <Button variant="primary" className="w-full">
                    Speaker separation is inaccurate
                  </Button>
                  <Button variant="default" bordered tooltip="显式 tooltip 优先展示" className="w-full">
                    Custom explicit tooltip wins over overflow
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" className="min-w-0 flex-1">
                    Flex-1 按钮 A：超长多语言文本自动截断并悬停提示
                  </Button>
                  <Button variant="primary" className="min-w-0 flex-1">
                    Flex-1 按钮 B：两列等宽不被包裹层破坏
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

/** 覆盖全部 variant，便于一眼对比禁用态在各 variant 上的表现 */
const BUTTON_VARIANTS = [
  'default',
  'secondary',
  'primary',
  'success',
  'warning',
  'danger',
  'info',
  'link',
  'ghost',
] as const

export default App
