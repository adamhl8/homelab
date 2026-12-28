import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { type } from "arktype"
import type { Result } from "ts-explicit-errors"
import { err, isErr } from "ts-explicit-errors"

import type { NewRun, RunState, UnfinishedRun } from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"
import { createRun, isUnfinished, loadRun } from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"
import { startProgress } from "#hosts/macbook/files/pi/extensions/workflow/stage-list-changes.ts"
import type { StagePlace } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"
import { findCurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"
import { loadWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/workflows.ts"

export interface WorkflowSession {
  pi: ExtensionAPI
  ctx: ExtensionContext
}

export const WORKFLOW_TOOL_NAME = "workflow"

const ENTRY_TYPE = "workflow"

/** What a session is on: a saved run by its name, or a run without a name by its workflow. */
type Attachment = typeof attachmentSchema.infer

const attachmentSchema = type({ name: "string" }).or({ workflow: "string" })

/** Reads only the session's current branch, because `/tree` can go back to before the run was started. */
export const getAttachment = (ctx: ExtensionContext): Attachment | undefined => {
  const attachments = ctx.sessionManager
    .getBranch()
    .flatMap((entry) => (entry.type === "custom" && entry.customType === ENTRY_TYPE ? [entry.data] : []))
  const attachment = attachmentSchema(attachments.at(-1))
  return attachment instanceof type.errors ? undefined : attachment
}

/** Saves which run the session is on. The agent never sees it. */
export const attachRun = (pi: ExtensionAPI, attachment: Attachment): void => {
  pi.appendEntry(ENTRY_TYPE, attachment)
}

export const createAttachedRun = async (session: WorkflowSession, newRun: NewRun): Promise<Result> => {
  const { pi, ctx } = session
  const createResult = await createRun(ctx.cwd, newRun)
  if (isErr(createResult)) return createResult
  attachRun(pi, { name: newRun.name })
}

export const detachRun = (pi: ExtensionAPI): void => {
  pi.appendEntry(ENTRY_TYPE, {})
}

/** A run that only the session knows about. It's always at its first stage. */
interface UnnamedRun extends RunState {
  currentStage: StagePlace
}

export type ActiveRun = UnfinishedRun | UnnamedRun

export const isNamed = (run: ActiveRun): run is UnfinishedRun => "name" in run

/** The run a session is on. A finished one counts as none. */
export type AttachedRun = Result<ActiveRun | undefined>

const loadUnnamedRun = async (workflow: string): Promise<Result<UnnamedRun | undefined>> => {
  const config = await loadWorkflow(workflow)
  if (isErr(config)) return config
  const progress = startProgress(config)
  const currentStage = findCurrentStage(progress)
  return currentStage && { workflow, progress, currentStage }
}

export const loadAttachedRun = async (ctx: ExtensionContext): Promise<AttachedRun> => {
  const attachment = getAttachment(ctx)
  if (!attachment) return undefined
  if ("workflow" in attachment) return loadUnnamedRun(attachment.workflow)

  const { name } = attachment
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
