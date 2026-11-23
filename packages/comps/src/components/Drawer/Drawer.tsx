'use client'

import { useComposedRef, useFocusScope, useKeyboardLayer } from 'hooks'
import { X } from 'lucide-react'
import { memo } from 'react'
import { Z } from '../../constants/z-index'
import { KeyboardLayerHostContext } from '../../hooks/useKeyboardLayerHost'
import { useAriaT } from '../../i18n'
import type { DrawerProps } from './types'
import { getDrawerClasses } from './utils'

export const Drawer = memo(({
  ref,
  className = '',
  children,
  position = 'right',
  open = false,
  onClose,
  overlay = true,
  closeButton = true,
  closeOnOverlayClick = true,
  closeIcon,
  ariaLabel,
  ariaLabelledby,
}: DrawerProps) => {
  const { setRef, elementRef } = useComposedRef<HTMLDivElement>({ ref })
  const t = useAriaT()
  /** aria-modal 抽屉：打开时焦点移入，Tab 困在抽屉内，关闭时归还焦点 */
  const { onKeyDown: handleFocusKeyDown } = useFocusScope({
    active: open,
    containerRef: elementRef,
    trap: true,
  })

  // Calc transform and opacity classes for different positions
  const getTransformClass = () => {
    if (!open) {
      switch (position) {
        case 'top':
          return '-translate-y-full'
        case 'bottom':
          return 'translate-y-full'
        case 'left':
          return '-translate-x-full'
        case 'right':
          return 'translate-x-full'
      }
    }
    return 'translate-0'
  }

  // Handle overlay click
  const handleOverlayClick = () => {
    if (closeOnOverlayClick && onClose) {
      onClose()
    }
  }

  useKeyboardLayer({
    active: open,
    keys: ['Escape'],
    priority: Z.overlay + 1,
    allowRepeat: false,
    onKeyDown: onClose,
  })

  const drawerClasses = getDrawerClasses(
    position,
    'absolute bg-background shadow-lg dark:shadow-none dark:border-border transition-all duration-300 ease-in-out',
  )
  const transformClass = getTransformClass()

  return (
    <>
      { overlay && (
        <div
          className={ `absolute inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-300 ${
            open
              ? 'opacity-100'
              : 'opacity-0 pointer-events-none'
          }` }
          onClick={ handleOverlayClick }
          aria-hidden="true"
        />
      ) }
      <div
        ref={ setRef }
        role="dialog"
        aria-modal="true"
        aria-label={ ariaLabel }
        aria-labelledby={ ariaLabelledby }
        tabIndex={ -1 }
        onKeyDown={ handleFocusKeyDown }
        className={ `${drawerClasses} ${transformClass} ${className} ${
          open
            ? 'visible'
            : 'invisible'
        }` }
        style={ {
          zIndex: Z.overlay + 1,
        } }
      >
        { closeButton && (
          <button
            onClick={ onClose }
            className="absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:outline-hidden"
            aria-label={ t('closeDrawer') }
          >
            { closeIcon ?? <X className="h-5 w-5" /> }
            <span className="sr-only">{ t('closeDrawer') }</span>
          </button>
        ) }
        { /* 抽屉里不走 Portal 的下拉 / 面板据此把键盘优先级抬到抽屉之上 */ }
        <KeyboardLayerHostContext.Provider value={ Z.overlay + 1 }>
          { children }
        </KeyboardLayerHostContext.Provider>
      </div>
    </>
  )
})

Drawer.displayName = 'Drawer'
