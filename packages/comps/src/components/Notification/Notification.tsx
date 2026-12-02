'use client'

import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { memo, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { MemoExoticComponent } from 'react'
import { cn } from 'utils'
import { Z } from '../../constants/z-index'
import { MOTION_TRANSITIONS } from '../Animate'
import { DURATION, positionStyles, variantStyles } from './constants'
import { extendNotification } from './subcomponents/extendNotification'
import type { NotificationProps, NotificationType } from './types'

const InnerNotification = ({ ref, ...props }: NotificationProps) => {
  const {
    className,
    style,
    variant = 'default',
    position = 'topRight',
    content,
    icon,
    showClose = false,
    duration = DURATION,
    onClose,
    onShow,
    zIndex = Z.toast,
  } = props

  const [visible, setVisible] = useState(true)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const styles = variantStyles[variant]
  const Icon = icon || styles.icon
  const positionStyle = positionStyles[position]

  useImperativeHandle(ref, () => ({
    hide: () => {
      setVisible(false)
    },
  }))

  const handleClose = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
    }
    setVisible(false)
    onClose?.()
  }

  useEffect(() => {
    onShow?.()

    if (duration > 0) {
      timerRef.current = setTimeout(() => {
        handleClose()
      }, duration)
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
    }
  }, [duration, onShow, onClose])

  return (
    <AnimatePresence>
      { visible && (
        <motion.div
          initial={ positionStyle.initial }
          animate={ positionStyle.animate }
          exit={ { ...positionStyle.initial, transition: MOTION_TRANSITIONS.exit } }
          transition={ MOTION_TRANSITIONS.quick }
          style={ { zIndex, ...style } }
          className={ cn(
            'fixed',
            positionStyle.container,
            'flex items-start gap-3 px-4 py-3 min-w-[320px] max-w-105',
            'rounded-lg shadow-toast dark:shadow-none dark:border dark:border-border',
            styles.bg,
            className,
          ) }
        >
          <div
            className={ cn(
              'flex size-5 items-center justify-center rounded-full shrink-0 mt-0.5',
              styles.iconBg,
              variant === 'loading' && 'animate-spin',
            ) }
          >
            <Icon
              className={ cn(
                'size-full',
                styles.accent,
                variant === 'loading' && 'size-4',
              ) }
            />
          </div>
          <div className={ cn('flex-1 text-sm', styles.accent) }>{ content }</div>
          { showClose && (
            <button
              onClick={ handleClose }
              className={ cn(
                'flex h-5 w-5 items-center justify-center rounded-full shrink-0 mt-0.5',
                'hover:bg-background3',
                'transition-colors',
              ) }
            >
              <X className="text-text2 h-3 w-3" />
            </button>
          ) }
        </motion.div>
      ) }
    </AnimatePresence>
  )
}

export const Notification = memo(InnerNotification) as unknown as NotificationType<MemoExoticComponent<typeof InnerNotification>>
Notification.displayName = 'Notification'

extendNotification()
