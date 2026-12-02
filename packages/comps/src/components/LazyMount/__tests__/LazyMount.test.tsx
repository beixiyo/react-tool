import { act, cleanup, render, screen } from '@testing-library/react'
import { memo, Suspense, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LazyMount, lazyPreload } from '..'

describe('LazyMount & lazyPreload', () => {
  afterEach(() => {
    cleanup()
  })

  it('lazyPreload 支持具名组件直接返回，预热完成后首帧同步直挂且不触发 Suspense fallback', async () => {
    const NamedPanel = memo(({ text }: { text: string }) => <div>{ text }</div>)
    const Panel = lazyPreload(async () => NamedPanel)

    expect(Panel.isLoaded()).toBe(false)
    await Panel.preload()
    expect(Panel.isLoaded()).toBe(true)

    render(
      <Suspense fallback={ <div>skeleton</div> }>
        <Panel text="mounted-sync" />
      </Suspense>,
    )

    expect(screen.getByText('mounted-sync')).toBeTruthy()
    expect(screen.queryByText('skeleton')).toBeNull()
  })

  it('lazyPreload 未预热首次走 Suspense 挂载后，后续重渲染不会切换组件类型导致子树状态丢失', async () => {
    let resolveLoad!: (comp: () => React.JSX.Element) => void
    const Panel = lazyPreload(() =>
      new Promise<() => React.JSX.Element>((resolve) => {
        resolveLoad = resolve
      })
    )

    function StatefulChild() {
      const [draft, setDraft] = useState('initial')
      return <input aria-label="draft-input" value={ draft } onChange={ (e) => setDraft(e.target.value) } />
    }

    const { rerender } = render(
      <Suspense fallback={ <div>loading</div> }>
        <Panel />
      </Suspense>,
    )
    expect(screen.getByText('loading')).toBeTruthy()

    await act(async () => {
      resolveLoad(StatefulChild)
    })

    const input = screen.getByLabelText('draft-input') as HTMLInputElement
    await act(async () => {
      input.focus()
    })
    expect(document.activeElement).toBe(input)

    /** 此时 Panel.isLoaded() 已变为 true，父组件重渲染不得导致 StatefulChild 卸载重挂 */
    expect(Panel.isLoaded()).toBe(true)
    rerender(
      <Suspense fallback={ <div>loading</div> }>
        <Panel />
      </Suspense>,
    )
    expect(screen.getByLabelText('draft-input')).toBe(input)
  })

  it('lazyPreload 加载失败后清理在途状态，允许后续重试成功', async () => {
    let count = 0
    const Panel = lazyPreload(async () => {
      count += 1
      if (count === 1) throw new Error('network error')
      return { default: () => <div>recovered</div> }
    })

    await expect(Panel.preload()).rejects.toThrow('network error')
    expect(Panel.isLoaded()).toBe(false)

    await expect(Panel.preload()).resolves.toBeTypeOf('function')
    expect(Panel.isLoaded()).toBe(true)
  })

  it('LazyMount 在 when 首次为 true 前不渲染子树，激活后即使 when 回落仍保持常驻', () => {
    const mountSpy = vi.fn()
    function Child() {
      mountSpy()
      return <div>latched-content</div>
    }

    const { rerender } = render(
      <LazyMount when={ false }>
        <Child />
      </LazyMount>,
    )
    expect(mountSpy).not.toHaveBeenCalled()
    expect(screen.queryByText('latched-content')).toBeNull()

    rerender(
      <LazyMount when>
        <Child />
      </LazyMount>,
    )
    expect(mountSpy).toHaveBeenCalledTimes(1)
    expect(screen.getByText('latched-content')).toBeTruthy()

    rerender(
      <LazyMount when={ false }>
        <Child />
      </LazyMount>,
    )
    expect(screen.getByText('latched-content')).toBeTruthy()
  })

  it('LazyMount 省略 when 时默认立即挂载子树', () => {
    render(
      <LazyMount>
        <div>default-mounted</div>
      </LazyMount>,
    )
    expect(screen.getByText('default-mounted')).toBeTruthy()
  })
})
