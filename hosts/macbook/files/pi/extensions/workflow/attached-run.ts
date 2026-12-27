import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { type } from "arktype"
import type { Result } from "ts-explicit-errors"
import { err, isErr } from "ts-explicit-errors"

import type { UnfinishedRun } from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"
import { isUnfinished, loadRun } from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"

export interface WorkflowSession {
  pi: ExtensionAPI
  ctx: ExtensionContext
}

export const WORKFLOW_TOOL_NAME = "workflow"

const ENTRY_TYPE = "workflow"

const attachmentSchema = type({ "name?": "string" })

/** Reads only the session's current branch, because `/tree` can go back to before the run was started. */
const getAttachedName = (ctx: ExtensionContext): string | undefined => {
  const attachments = ctx.sessionManager
    .getBranch()
    .flatMap((entry) => (entry.type === "custom" && entry.customType === ENTRY_TYPE ? [entry.data] : []))
  const attachment = attachmentSchema(attachments.at(-1))
  return attachment instanceof type.errors ? undefined : attachment.name
}

/** Saves which run the session is on. The agent never sees it. */
export const attachRun = (pi: ExtensionAPI, name: string): void => {
  pi.appendEntry(ENTRY_TYPE, { name })
}

export const detachRun = (pi: ExtensionAPI): void => {
  pi.appendEntry(ENTRY_TYPE, {})
}

/** The run a session is on. A finished one counts as none. */
export type AttachedRun = Result<UnfinishedRun | undefined>

export const loadAttachedRun = async (ctx: ExtensionContext): Promise<AttachedRun> => {
  const name = getAttachedName(ctx)
  if (!name) return undefined
  const run = await loadRun(ctx.cwd, name)
  if (isErr(run)) return err(`failed to load the run '${name}'`, run)
  return isUnfinished(run) ? run : undefined
}

/** Gives the agent the `workflow` tool only while the session is on a run, even one that can't be loaded. */
export const syncWorkflowTool = (pi: ExtensionAPI, run: AttachedRun): void => {
  const isAttached = run !== undefined
  const activeTools = pi.getActiveTools()
  if (activeTools.includes(WORKFLOW_TOOL_NAME) === isAttached) return

  const otherTools = activeTools.filter((name) => name !== WORKFLOW_TOOL_NAME)
  pi.setActiveTools(isAttached ? [...otherTools, WORKFLOW_TOOL_NAME] : otherTools)
}
