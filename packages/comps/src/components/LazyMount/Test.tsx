import { useMemo, useState } from 'react'
import { Button } from '../Button'
import { Card } from '../Card'
import { ThemeToggle } from '../ThemeToggle'
import { LazyMount, lazyPreload } from '.'

function DemoHeavyPanel({ title }: { title: string }) {
  const [count, setCount] = useState(0)
  return (
    <div className="border-border bg-background2 flex items-center justify-between rounded-lg border p-4">
      <div>
        <div className="text-text text-sm font-medium">{ title }</div>
        <div className="text-text2 text-xs">内部状态保留计数：{ count }</div>
      </div>
      <Button size="sm" onClick={ () => setCount((c) => c + 1) }>
        +1
      </Button>
    </div>
  )
}

function createDelayedPanel(delayMs: number) {
  return lazyPreload(
    () =>
      new Promise<typeof DemoHeavyPanel>((resolve) => {
        setTimeout(() => resolve(DemoHeavyPanel), delayMs)
      }),
  )
}

function LazyMountTest() {
  const [seed, setSeed] = useState(0)
  const [open, setOpen] = useState(false)
  const [preloaded, setPreloaded] = useState(false)
  const [preloading, setPreloading] = useState(false)

  const PreloadablePanel = useMemo(() => createDelayedPanel(800), [seed])

  const handlePreload = async () => {
    if (preloaded || preloading) return
    setPreloading(true)
    await PreloadablePanel.preload()
    setPreloading(false)
    setPreloaded(true)
  }

  const handleReset = () => {
    setOpen(false)
    setPreloaded(false)
    setPreloading(false)
    setSeed((s) => s + 1)
  }

  return (
    <div className="bg-background text-text h-screen overflow-auto p-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <ThemeToggle />
        <div className="text-xl font-semibold">LazyMount & lazyPreload - Test</div>

        <Card className="flex flex-col gap-4 p-6">
          <div className="text-text2 text-sm">
            先点击「预热模块」再点「切换显示」，模块会 0ms 同步直出不闪骨架；直接点击「切换显示」则走 Suspense 骨架屏，激活后收起仍保留内部计数状态。
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={ handlePreload } disabled={ preloaded || preloading }>
              { preloaded
                ? '已预热就绪'
                : preloading
                  ? '预热中 (800ms)...'
                  : '预热模块' }
            </Button>
            <Button onClick={ () => setOpen((v) => !v) }>
              { open
                ? '隐藏面板（保持挂载）'
                : '显示面板' }
            </Button>
            <Button onClick={ handleReset }>
              重置实例
            </Button>
          </div>

          <div className={ open
            ? 'block'
            : 'hidden' }
          >
            <LazyMount
              key={ seed }
              when={ open }
              fallback={ <div className="bg-background3 h-16 w-full animate-pulse rounded-lg" /> }
            >
              <PreloadablePanel title="可预热重型面板" />
            </LazyMount>
          </div>
        </Card>
      </div>
    </div>
  )
}

export default LazyMountTest
