import { handlers as chatHandlers } from './chat'
import { todoLabHandlers } from './todoLab'

export const handlers = [...chatHandlers, ...todoLabHandlers]
