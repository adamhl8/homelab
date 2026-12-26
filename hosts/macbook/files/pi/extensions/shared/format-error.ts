import { upperFirst } from "es-toolkit"
import { messageChain } from "ts-explicit-errors"

export const formatError = (error: Error): string => upperFirst(messageChain(error))
