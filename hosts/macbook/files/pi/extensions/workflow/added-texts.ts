import type { ContextEvent, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { isErr } from "ts-explicit-errors"

import type { AgentText } from "#hosts/macbook/files/pi/extensions/workflow/agent-texts.ts"
import {
  buildErrorText,
  buildPromptText,
  buildStageText,
  STOP_TEXT,
} from "#hosts/macbook/files/pi/extensions/workflow/agent-texts.ts"
import type { WorkflowSession } from "#hosts/macbook/files/pi/extensions/workflow/attached-workflow.ts"
import { loadAttachedWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/attached-workflow.ts"
import { loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"

const buildNeededTexts = async (session: WorkflowSession): Promise<AgentText[]> => {
  const { pi, ctx } = session
  const workflow = await loadAttachedWorkflow(ctx)
  if (!workflow) return [STOP_TEXT]
  if (isErr(workflow)) return [buildErrorText(workflow)]
  const config = await loadWorkflowConfig()
  if (isErr(config)) return [buildErrorText(config)]

  const stageText = buildStageText(workflow, config, pi.getCommands())
  return config.prompt === undefined ? [stageText] : [buildPromptText(workflow.name, config.prompt), stageText]
}

/** Looks at the whole branch, because a summary can still have the instructions from before a compaction. */
const needsStopText = (ctx: ExtensionContext): boolean => {
  const lastType = ctx.sessionManager
    .getBranch()
    .flatMap((entry) => (entry.type === "custom_message" ? [entry.customType] : []))
    .findLast((customType) => customType.startsWith("workflow-"))
  return lastType !== undefined && lastType !== STOP_TEXT.customType
}

/** Finds the needed texts that differ from the newest one of their kind. A text before the last stop doesn't count. */
const listMissingTexts = async (session: WorkflowSession): Promise<AgentText[]> => {
  const { ctx } = session
  const neededTexts = await buildNeededTexts(session)
  const { messages } = ctx.sessionManager.buildSessionProjection()
  const customMessages = messages.filter((message) => message.role === "custom")
  const stopIndex = customMessages.findLastIndex(({ customType }) => customType === STOP_TEXT.customType)
  const activeMessages = customMessages.slice(stopIndex + 1)

  return neededTexts.filter(({ customType, content }) => {
    if (customType === STOP_TEXT.customType) return needsStopText(ctx)
    return activeMessages.findLast((message) => message.customType === customType)?.content !== content
  })
}

export const saveMissingTexts = async (session: WorkflowSession): Promise<void> => {
  const missingTexts = await listMissingTexts(session)
  for (const text of missingTexts) session.pi.sendMessage({ ...text, display: true }, { triggerTurn: false })
}

type Messages = ContextEvent["messages"]

export const addMissingTexts = async (session: WorkflowSession, messages: Messages): Promise<Messages> => {
  const missingTexts = await listMissingTexts(session)
  const timestamp = Date.now()
  const missingMessages = missingTexts.map(({ customType, content }): Messages[number] => ({
    role: "custom",
    customType,
    content,
    display: true,
    timestamp,
  }))
  return [...messages, ...missingMessages]
}
