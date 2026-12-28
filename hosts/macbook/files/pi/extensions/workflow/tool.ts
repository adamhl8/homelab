import type { ExtensionAPI } from "@earendil-works/pi-coding-agent"
import type { Result } from "ts-explicit-errors"
import { err, isErr, messageChain } from "ts-explicit-errors"

import { formatError } from "#hosts/macbook/files/pi/extensions/shared/format-error.ts"
import type { ActiveRun, WorkflowSession } from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import {
  createAttachedRun,
  detachRun,
  isNamed,
  loadAttachedRun,
  WORKFLOW_TOOL_NAME,
} from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import type { UnfinishedRun } from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"
import { deleteRun, saveProgress } from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"
import {
  addItems,
  addStage,
  finishRun,
  goToStage,
  removeItem,
  removeStage,
  renameItem,
} from "#hosts/macbook/files/pi/extensions/workflow/stage-list-changes.ts"
import { formatStageList } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"
import type { WorkflowCall } from "#hosts/macbook/files/pi/extensions/workflow/tool/call.ts"
import { callSchema, parametersSchema } from "#hosts/macbook/files/pi/extensions/workflow/tool/call.ts"
import { loadWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/workflows.ts"

const DESCRIPTION = `
Move through the stages of the workflow run this session is on, and change them.

A workflow is a list of stages to go through with the user, one at a time. A run is one time it's started. You get the instructions for a stage when it starts. Some stages repeat for each item, like each piece of a feature. Items are numbered 1, then 1a inside it, then 1a1. A stage in an item has its number in front, like "1a Build".

- name: give the run its \`name\`, which creates its folder. Until then, only \`name\` and \`list\` work. The name can't be changed later.
- go: make \`stage\` the current one. It can be any stage, before or after this one. Going forward marks the one you leave as done, unless you set \`skipped\`.
- add-items: add \`items\` and their stages. They go at the end, or at the end of the item in \`in\`, or next to the item in \`before\` or \`after\`.
- rename: change an item's \`title\`. To split an item, rename it for its first part and add the others after it.
- add-stage: add \`stage\` next to the stage in \`before\` or \`after\`. Give its name without a number. Set \`prompt\` only for a stage that isn't in the workflow's config, because it replaces the config's instructions.
- remove: remove a \`stage\`, or an \`item\` with all its stages.
- list: show every stage and item.
- finish: end the whole run, with any stages that are left. It can't be picked up again after that. It marks the current stage as done too, unless you set \`skipped\`. Set \`folder\` to "keep" or "delete", for what happens to the run's folder. Deleting is permanent. Ask the user which one they want, and wait for their answer before you call this.

Numbers are positions, so they can change when you add or remove something, even between two calls in one reply. To remove several items, start with the last one. Use the numbers from the latest result, or get them with list. After changing stages or items, update any document that describes them.
`.trim()

type WorkflowChange = Exclude<WorkflowCall, { action: "name" | "list" }>

const changeProgress = async (run: UnfinishedRun, change: WorkflowChange): Promise<Result<Progress>> => {
  const { workflow, progress } = run
  if (change.action === "go") return goToStage(progress, change)
  if (change.action === "rename") return renameItem(progress, change)
  if (change.action === "finish") return finishRun(progress, change)
  if (change.action === "remove")
    return "item" in change ? removeItem(progress, change.item) : removeStage(progress, change.stage)

  const config = await loadWorkflow(workflow)
  if (isErr(config)) return config
  return change.action === "add-items" ? addItems(progress, change, config) : addStage(progress, change, config)
}

const describeChange = (change: Exclude<WorkflowChange, { action: "go" | "finish" }>): string => {
  if (change.action === "add-items") return "Added the items."
  if (change.action === "add-stage") return "Added the stage."
  if (change.action === "rename") return `Renamed ${change.item}.`
  return `Removed ${"item" in change ? change.item : change.stage}.`
}

const nameRun = async (session: WorkflowSession, run: ActiveRun, name: string): Promise<Result<string>> => {
  if (isNamed(run)) return err(`the run is already named '${run.name}', and a name is final`, undefined)
  const { workflow, progress } = run
  const createResult = await createAttachedRun(session, { name, workflow, progress })
  if (isErr(createResult)) return createResult
  return `Named the run ${name}.`
}

const handleCall = async (session: WorkflowSession, call: WorkflowCall): Promise<Result<string>> => {
  const { pi, ctx } = session
  const run = await loadAttachedRun(ctx)
  if (isErr(run)) return run
  if (!run) return err("this session isn't on an unfinished run anymore", undefined)
  const stageList = formatStageList(run.progress)
  if (call.action === "list") return stageList
  if (call.action === "name") return nameRun(session, run, call.name)
  if (!isNamed(run)) return err("the run doesn't have a name yet, name it first", undefined)
  const { name, workflow, dir, currentStage } = run

  const progress = await changeProgress(run, call)
  if (isErr(progress)) return err(`${messageChain(progress)}\n\n${stageList}`, undefined)
  const saveResult = await saveProgress(dir, { workflow, progress })
  if (isErr(saveResult)) return saveResult

  if (call.action === "go")
    return call.stage === currentStage.label ? `Already at ${call.stage}.` : `Now at ${call.stage}.`
  if (call.action === "finish") {
    // Take the session off the run, because its folder can be deleted now.
    detachRun(pi)
    if (call.folder === "keep") return `Finished ${name}.`
    const deleteResult = await deleteRun(dir)
    if (isErr(deleteResult)) return err(`finished '${name}', but its folder is still there`, deleteResult)
    return `Finished ${name} and deleted its folder.`
  }
  // Give the whole list again, because a change can move the numbers.
  return `${describeChange(call)}\n\n${formatStageList(progress)}`
}

export const registerWorkflowTool = (pi: ExtensionAPI): void => {
  pi.registerTool({
    name: WORKFLOW_TOOL_NAME,
    label: "Workflow",
    description: DESCRIPTION,
    parameters: parametersSchema.toJsonSchema(),
    exposure: "model-only",
    defaultActive: false,
    // Run every call in a reply in order, because one can rely on the numbers from the one before it.
    executionMode: "sequential",
    // oxlint-disable-next-line max-params - Pi passes them in this order
    execute: async (_id, params, _signal, _onUpdate, ctx) => {
      const message = await handleCall({ pi, ctx }, callSchema.assert(params))
      if (isErr(message)) throw new Error(formatError(message))
      return { content: [{ type: "text", text: message }], details: undefined }
    },
  })
}
