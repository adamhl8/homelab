import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { type } from "arktype"
import type { Result } from "ts-explicit-errors"
import { err, isErr } from "ts-explicit-errors"

import type { UnfinishedWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/saved-workflows.ts"
import { isUnfinished, loadWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/saved-workflows.ts"

export interface WorkflowSession {
  pi: ExtensionAPI
  ctx: ExtensionContext
}

export const WORKFLOW_TOOL_NAME = "workflow"

const ENTRY_TYPE = "workflow"

const attachmentSchema = type({ "name?": "string" })

/** Reads only the session's current branch, because `/tree` can go back to before the workflow was started. */
const getAttachedName = (ctx: ExtensionContext): string | undefined => {
  const attachments = ctx.sessionManager
    .getBranch()
    .flatMap((entry) => (entry.type === "custom" && entry.customType === ENTRY_TYPE ? [entry.data] : []))
  const attachment = attachmentSchema(attachments.at(-1))
  return attachment instanceof type.errors ? undefined : attachment.name
}

/** Saves which workflow the session is on. The agent never sees it. */
export const attachWorkflow = (pi: ExtensionAPI, name: string): void => {
  pi.appendEntry(ENTRY_TYPE, { name })
}

export const detachWorkflow = (pi: ExtensionAPI): void => {
  pi.appendEntry(ENTRY_TYPE, {})
}

/** The workflow a session is on. A finished one counts as none. */
export type AttachedWorkflow = Result<UnfinishedWorkflow | undefined>

export const loadAttachedWorkflow = async (ctx: ExtensionContext): Promise<AttachedWorkflow> => {
  const name = getAttachedName(ctx)
  if (!name) return undefined
  const workflow = await loadWorkflow(ctx.cwd, name)
  if (isErr(workflow)) return err(`failed to load the workflow '${name}'`, workflow)
  return isUnfinished(workflow) ? workflow : undefined
}

/** Gives the agent the `workflow` tool only while the session is on a workflow, even one that can't be loaded. */
export const syncWorkflowTool = (pi: ExtensionAPI, workflow: AttachedWorkflow): void => {
  const isAttached = workflow !== undefined
  const activeTools = pi.getActiveTools()
  if (activeTools.includes(WORKFLOW_TOOL_NAME) === isAttached) return

  const otherTools = activeTools.filter((name) => name !== WORKFLOW_TOOL_NAME)
  pi.setActiveTools(isAttached ? [...otherTools, WORKFLOW_TOOL_NAME] : otherTools)
}
