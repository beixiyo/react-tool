'use client'

import { Infinity as InfinityIcon } from 'lucide-react'
import { useState } from 'react'
import { ThemeToggle } from '../ThemeToggle'
import { Slider } from './index'

/**
 * Slider 组件测试页面
 */
function SliderTest() {
  const [value1, setValue1] = useState(30)
  const [value2, setValue2] = useState<[number, number]>([20, 60])
  const [value3, setValue3] = useState(50)
  const [value4, setValue4] = useState(75)
  const [value5, setValue5] = useState(40)
  const [usagePercent, setUsagePercent] = useState(66)
  const [unlimitedPercent, setUnlimitedPercent] = useState(64)
  const [tooltipMode, setTooltipMode] = useState<'auto' | 'open' | 'closed'>('open')

  return (
    <div className="bg-background h-screen overflow-auto p-6">
      <div className="mx-auto max-w-4xl space-y-12">
        { /* 页面头部 */ }
        <div className="text-center">
          <div className="mb-6 flex justify-center">
            <ThemeToggle />
          </div>
          <h1 className="text-text mb-4 text-3xl font-bold">
            Slider 组件测试
          </h1>
          <p className="text-text2 text-lg">
            测试滑块小球对齐、Tooltip 跟随和拖拽响应性
          </p>
        </div>

        { /* 测试区域 */ }
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          { /* 基础滑块 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              基础滑块 - 测试小球对齐
            </h2>
            <div className="mb-4">
              <Slider
                ariaLabel="基础滑块数值"
                value={ value1 }
                onChange={ (val) => setValue1(val as number) }
                tooltip={ { formatter: (val) => `${val}%` } }
              />
            </div>
            <p className="text-text2 text-sm">
              当前值:{' '}
              <span className="text-systemBlue font-medium">
                { value1 }
                %
              </span>
            </p>
            <p className="text-text3 mt-2 text-xs">
              点击轨道或按 Tab 聚焦手柄后，使用上下左右方向键调整数值
            </p>
          </div>

          { /* 范围滑块 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              范围滑块 - 测试双 Tooltip
            </h2>
            <div className="mb-4">
              <Slider
                range
                value={ value2 }
                onChange={ (val) => setValue2(val) }
                tooltip={ { formatter: (val) => `${val}%` } }
              />
            </div>
            <p className="text-text2 text-sm">
              当前范围: [
              <span className="text-systemBlue font-medium">
                { value2[0] }
                %
              </span>
              ,
              <span className="text-systemBlue font-medium">
                { value2[1] }
                %
              </span>
              ]
            </p>
            <p className="text-text3 mt-2 text-xs">
              拖拽测试：两个小球都应有独立的 Tooltip 跟随
            </p>
          </div>

          { /* 带刻度滑块 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              带刻度滑块
            </h2>
            <div className="mb-8">
              <Slider
                value={ value3 }
                marks={ {
                  0: '0',
                  25: '25',
                  50: '50',
                  75: '75',
                  100: '100',
                } }
                onChange={ (val) => setValue3(val as number) }
                tooltip={ { formatter: (val) => `${val}` } }
              />
            </div>
            <p className="text-text2 text-sm">
              当前值: <span className="text-systemBlue font-medium">{ value3 }</span>
            </p>
          </div>

          { /* 步长滑块 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              步长滑块 (step=10)
            </h2>
            <div className="mb-4">
              <Slider
                value={ value3 }
                step={ 10 }
                onChange={ (val) => setValue3(val as number) }
                tooltip={ { formatter: (val) => `${val}` } }
              />
            </div>
            <p className="text-text2 text-sm">
              步长值: <span className="text-systemBlue font-medium">{ value3 }</span>
            </p>
          </div>
        </div>

        { /* 特殊布局测试 */ }
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          { /* 垂直滑块 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              垂直滑块 - 测试垂直对齐
            </h2>
            <div className="flex h-48 items-center justify-center">
              <Slider
                vertical
                value={ value1 }
                onChange={ (val) => setValue1(val as number) }
                tooltip={ { formatter: (val) => `${val}%` } }
              />
            </div>
            <p className="text-text2 mt-4 text-center text-sm">
              垂直值:{' '}
              <span className="text-systemBlue font-medium">
                { value1 }
                %
              </span>
            </p>
            <p className="text-text3 mt-2 text-center text-xs">
              垂直模式：小球应居中对齐，Tooltip 在侧边显示
            </p>
          </div>

          { /* 禁用状态 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              禁用滑块
            </h2>
            <div className="mb-4">
              <Slider
                disabled
                value={ 40 }
              />
            </div>
            <p className="text-text2 text-sm">
              禁用状态的滑块无法交互
            </p>
          </div>
        </div>

        { /* 样式自定义测试 */ }
        <div className="space-y-8">
          { /* 自定义主题 1 - 绿色主题 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              自定义样式 - 绿色主题
            </h2>
            <div className="mb-4">
              <Slider
                value={ value1 }
                onChange={ (val) => setValue1(val as number) }
                tooltip={ { formatter: (val) => `${val}%` } }
                styleConfig={ {
                  handle: {
                    color: 'bg-background border-systemGreen',
                    focus: 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-systemGreen',
                  },
                  fill: {
                    color: 'bg-systemGreen',
                  },
                  marks: {
                    activeDotColor: 'bg-systemGreen border-systemGreen',
                  },
                } }
              />
            </div>
            <p className="text-text2 text-sm">
              绿色主题滑块
            </p>
          </div>

          { /* 自定义主题 2 - 紫色主题，大尺寸 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              自定义样式 - 紫色主题（大尺寸）
            </h2>
            <div className="mb-4">
              <Slider
                value={ value2 }
                range
                onChange={ (val) => setValue2(val as [number, number]) }
                tooltip={ { formatter: (val) => `${val}%` } }
                styleConfig={ {
                  handle: {
                    sizeClassName: 'w-6 h-6',
                    color: 'bg-background border-systemPurple',
                    border: 'border-3',
                    focus: 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-systemPurple',
                  },
                  track: {
                    sizeClassName: 'h-2',
                    background: 'bg-systemPurple/10',
                  },
                  fill: {
                    color: 'bg-systemPurple',
                  },
                  marks: {
                    activeDotColor: 'bg-systemPurple border-systemPurple',
                  },
                } }
              />
            </div>
            <p className="text-text2 text-sm">
              紫色主题，更大的手柄和轨道
            </p>
          </div>

          { /* 自定义主题 3 - 橙色主题，方形手柄 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              自定义样式 - 橙色主题（方形手柄）
            </h2>
            <div className="mb-4">
              <Slider
                value={ value3 }
                onChange={ (val) => setValue3(val as number) }
                tooltip={ { formatter: (val) => `${val}` } }
                styleConfig={ {
                  handle: {
                    sizeClassName: 'w-4 h-4',
                    color: 'bg-systemOrange border-systemOrange',
                    rounded: 'rounded-xs',
                    focus: 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-systemOrange',
                  },
                  track: {
                    background: 'bg-systemOrange/10',
                    rounded: 'rounded-xs',
                  },
                  fill: {
                    color: 'bg-systemOrange',
                    rounded: 'rounded-xs',
                  },
                } }
              />
            </div>
            <p className="text-text2 text-sm">
              橙色主题，方形设计
            </p>
          </div>

          { /* 新增：自定义主题 4 - 红色渐变主题 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              自定义样式 - 红色渐变主题
            </h2>
            <div className="mb-4">
              <Slider
                value={ value4 }
                onChange={ (val) => setValue4(val as number) }
                tooltip={ { formatter: (val) => `${val}%` } }
                styleConfig={ {
                  handle: {
                    sizeClassName: 'w-5 h-5',
                    color: 'bg-linear-to-br from-systemRed/70 to-systemRed border-systemRed',
                    border: 'border',
                    hover: 'hover:shadow-button hover:shadow-systemRed/30',
                    focus: 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-systemRed',
                  },
                  track: {
                    background: 'bg-systemRed/10',
                  },
                  fill: {
                    color: 'bg-linear-to-r from-systemRed to-systemRed/70',
                  },
                } }
              />
            </div>
            <p className="text-text2 text-sm">
              红色渐变主题，带阴影效果
            </p>
          </div>

          { /* 新增：自定义主题 5 - 天蓝色主题，带刻度 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              自定义样式 - 天蓝色主题（带刻度）
            </h2>
            <div className="mb-8">
              <Slider
                value={ value5 }
                onChange={ (val) => setValue5(val as number) }
                marks={ {
                  0: '低',
                  25: '较低',
                  50: '中',
                  75: '较高',
                  100: '高',
                } }
                tooltip={ { formatter: (val) => `${val}%` } }
                styleConfig={ {
                  handle: {
                    color: 'bg-background border-systemBlue',
                    focus: 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-systemBlue',
                  },
                  track: {
                    background: 'bg-systemBlue/10',
                  },
                  fill: {
                    color: 'bg-systemBlue',
                  },
                  marks: {
                    dotColor: 'bg-background border-systemBlue/30',
                    activeDotColor: 'bg-systemBlue border-systemBlue',
                    labelColor: 'text-systemBlue',
                  },
                } }
              />
            </div>
            <p className="text-text2 text-sm">
              天蓝色主题，带自定义刻度标签
            </p>
          </div>
        </div>

        { /* 高级功能测试 */ }
        <div className="space-y-8">
          { /* 反向滑块 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              反向滑块 (reverse=true)
            </h2>
            <div className="mb-4">
              <Slider
                reverse
                value={ value1 }
                onChange={ (val) => setValue1(val as number) }
                tooltip={ { formatter: (val) => `${val}%` } }
              />
            </div>
            <p className="text-text2 text-sm">
              反向滑块，最大值在左侧
            </p>
          </div>

          { /* 只能拖拽到刻度点 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <h2 className="text-text mb-4 text-lg font-semibold">
              只能拖拽到刻度点 (dots=true)
            </h2>
            <div className="mb-8">
              <Slider
                value={ value3 }
                marks={ {
                  0: 'A',
                  25: 'B',
                  50: 'C',
                  75: 'D',
                  100: 'E',
                } }
                dots
                onChange={ (val) => setValue3(val as number) }
                tooltip={ {
                  formatter: (val) => {
                    const marks = { 0: 'A', 25: 'B', 50: 'C', 75: 'D', 100: 'E' }
                    return marks[val as keyof typeof marks] || val
                  },
                } }
              />
            </div>
            <p className="text-text2 text-sm">
              当前等级:{' '}
              <span className="text-systemBlue font-medium">
                { (() => {
                  const marks = { 0: 'A', 25: 'B', 50: 'C', 75: 'D', 100: 'E' }
                  return marks[value3 as keyof typeof marks] || value3
                })() }
              </span>
            </p>
          </div>
        </div>

        { /* 只读展示、常驻气泡与轨道内刻度 */ }
        <div className="space-y-8">
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-text text-lg font-semibold">
                  只读用量标尺（readOnly + tooltip.open + dotPlacement=&apos;on-track&apos;）
                </h2>
                <p className="text-text3 mt-1 text-xs">
                  不可拖拽/键盘修改，保持正常色彩不灰化；气泡常驻并跟随手柄对齐，白点嵌入粗轨道内
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-text2">模拟数值：</span>
                { [28, 66, 82].map((preset) => (
                  <button
                    key={ preset }
                    type="button"
                    onClick={ () => setUsagePercent(preset) }
                    className={
                      usagePercent === preset
                        ? 'bg-brand rounded-md px-2.5 py-1 text-white'
                        : 'bg-background border-border text-text2 hover:text-text rounded-md border px-2.5 py-1'
                    }
                  >
                    { Math.round((preset / 100) * 24) } h
                  </button>
                )) }
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              { /* 双基准点用量标尺 */ }
              <div className="rounded-2xl border border-[#E0E0FF] bg-background px-4 py-3 dark:border-border">
                <div className="relative pb-5.5 pt-18.5">
                  <Slider
                    readOnly
                    min={ 0 }
                    max={ 100 }
                    value={ usagePercent }
                    ariaLabel="月度用量标尺"
                    className="px-0"
                    marks={ {
                      7: {
                        label: 'Free · 5 h',
                        align: 'start',
                        labelClassName: 'font-normal text-text2/85',
                        style: { left: 0 },
                      },
                      86: {
                        label: 'Premium · 20 h',
                        align: 'end',
                        labelClassName: 'font-semibold text-brand',
                        style: { left: '90%' },
                      },
                    } }
                    tooltip={ {
                      open: true,
                      position: 'top',
                      offset: 10,
                      className: 'rounded-[12px] bg-background px-[12px] py-[4px] text-center drop-shadow-[0px_4px_16px_rgba(0,0,0,0.08)] dark:border dark:border-border',
                      formatter: (val) => (
                        <div className="flex flex-col items-center whitespace-nowrap">
                          <span className="text-[22px] font-semibold leading-8 text-brand">
                            { Math.round((val / 100) * 24) } h
                          </span>
                          <span className="text-[12px] font-medium leading-3.5 text-text2">
                            Usage this month
                          </span>
                        </div>
                      ),
                    } }
                    styleConfig={ {
                      track: {
                        sizeClassName: 'h-[14px]',
                        rounded: 'rounded-[8px]',
                        background: 'bg-[#E0E0FF] dark:bg-brand/20',
                      },
                      fill: {
                        color: 'bg-linear-to-r from-[#98A0FF] to-brand',
                        rounded: 'rounded-[8px]',
                      },
                      handle: {
                        sizeClassName: 'size-[14px]',
                        color: 'bg-brand border-white',
                        border: 'border-2',
                        hover: '',
                        focus: '',
                        style: { boxShadow: '0 1px 2px rgba(0, 0, 0, 0.08)' },
                      },
                      marks: {
                        dotPlacement: 'on-track',
                        dotSizeClassName: 'size-[6px]',
                        dotColor: 'bg-white/90',
                        activeDotColor: 'bg-white/85',
                        labelClassName: 'mt-[8px] text-[12px] leading-[14px]',
                      },
                    } }
                  />
                </div>
              </div>

              { /* 渐隐轨道 + 无右圆点无限标尺 */ }
              <div className="rounded-2xl border border-[#E0E0FF] bg-background px-4 py-3 dark:border-border">
                <div className="relative pb-5.5 pt-18.5">
                  <Slider
                    readOnly
                    min={ 0 }
                    max={ 100 }
                    value={ unlimitedPercent }
                    ariaLabel="累计用量标尺"
                    className="px-0"
                    marks={ {
                      7: {
                        label: 'Free · 5 h',
                        align: 'start',
                        labelClassName: 'font-normal text-text2/85',
                        style: { left: 0 },
                      },
                      100: {
                        showDot: false,
                        label: 'Unlimited',
                        align: 'end',
                        labelClassName: 'font-semibold text-brand',
                      },
                    } }
                    tooltip={ {
                      open: true,
                      position: 'top',
                      offset: 10,
                      className: 'rounded-[12px] bg-background px-[12px] py-[4px] text-center drop-shadow-[0px_4px_16px_rgba(0,0,0,0.08)] dark:border dark:border-border',
                      formatter: (val) => (
                        <div className="flex flex-col items-center whitespace-nowrap">
                          <span className="text-[22px] font-semibold leading-8 text-brand">
                            { Math.round((val / 100) * 50) } h
                          </span>
                          <span className="text-[12px] font-medium leading-3.5 text-text2">
                            Recorded so far
                          </span>
                        </div>
                      ),
                    } }
                    styleConfig={ {
                      track: {
                        sizeClassName: 'h-[14px]',
                        rounded: 'rounded-[8px]',
                        background: 'bg-[linear-gradient(90deg,#E0E0FF_0%,#E0E0FF_61.37%,rgba(224,224,255,0)_100%)] dark:bg-none dark:bg-brand/20',
                      },
                      fill: {
                        color: 'bg-linear-to-r from-[#98A0FF] to-brand',
                        rounded: 'rounded-[8px]',
                      },
                      handle: {
                        sizeClassName: 'size-[14px]',
                        color: 'bg-brand border-white',
                        border: 'border-2',
                        hover: '',
                        focus: '',
                        style: { boxShadow: '0 1px 2px rgba(0, 0, 0, 0.08)' },
                      },
                      marks: {
                        dotPlacement: 'on-track',
                        dotSizeClassName: 'size-[6px]',
                        dotColor: 'bg-white/90',
                        activeDotColor: 'bg-white/85',
                        labelClassName: 'mt-[8px] text-[12px] leading-[14px]',
                      },
                    } }
                  />
                  <InfinityIcon
                    aria-hidden
                    className="pointer-events-none absolute right-0 top-18.5 h-3.5 w-5 text-brand"
                  />
                </div>
              </div>
            </div>
          </div>

          { /* 受控 Tooltip 显隐 & 可拖拽轨道内刻度 */ }
          <div className="bg-background2 border-border rounded-lg border p-6 shadow-lg">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-text text-lg font-semibold">
                  受控 Tooltip 显隐 + 可交互轨道内刻度
                </h2>
                <p className="text-text3 mt-1 text-xs">
                  切换 tooltip.open（跟随悬停 / 常驻显示 / 始终隐藏），拖拽可同步观察右上方累计标尺数值
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                { (['auto', 'open', 'closed'] as const).map((mode) => (
                  <button
                    key={ mode }
                    type="button"
                    onClick={ () => setTooltipMode(mode) }
                    className={
                      tooltipMode === mode
                        ? 'bg-brand rounded-md px-2.5 py-1 text-white'
                        : 'bg-background border-border text-text2 hover:text-text rounded-md border px-2.5 py-1'
                    }
                  >
                    { mode === 'auto'
                      ? '悬停/拖拽'
                      : mode === 'open'
                      ? '常驻显示'
                      : '始终隐藏' }
                  </button>
                )) }
              </div>
            </div>

            <div className="pb-6 pt-12">
              <Slider
                value={ unlimitedPercent }
                onChange={ (val) => setUnlimitedPercent(val as number) }
                ariaLabel="受控 Tooltip 演示"
                marks={ {
                  0: { label: '0 h', align: 'start' },
                  50: { label: '25 h', align: 'center' },
                  100: { label: '50 h', align: 'end' },
                } }
                tooltip={ {
                  open: tooltipMode === 'auto'
                    ? undefined
                    : tooltipMode === 'open',
                  offset: 10,
                  formatter: (val) => `${Math.round((val / 100) * 50)} h`,
                } }
                styleConfig={ {
                  track: {
                    sizeClassName: 'h-2.5',
                  },
                  marks: {
                    dotPlacement: 'on-track',
                    dotSizeClassName: 'size-1.5',
                    dotColor: 'bg-text3/60',
                    activeDotColor: 'bg-white',
                  },
                } }
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SliderTest
