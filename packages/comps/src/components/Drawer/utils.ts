import type { DrawerPosition } from './types'

export function getDrawerClasses(
  position: DrawerPosition = 'right',
  baseClasses: string = '',
) {
  const positionClasses = {
    top: 'top-0 left-0 right-0 dark:border-b',
    bottom: 'bottom-0 left-0 right-0 dark:border-t',
    left: 'top-0 left-0 bottom-0 dark:border-r',
    right: 'top-0 right-0 bottom-0 dark:border-l',
  }

  return `${baseClasses} ${positionClasses[position]}`
}
