import path from "node:path"

import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent"
import { getAgentDir } from "@earendil-works/pi-coding-agent"
import { upperFirst } from "es-toolkit"
import type { Result } from "ts-explicit-errors"
import { err, filterMap, isErr, messageChain } from "ts-explicit-errors"

import {
  attachWorkflow,
  detachWorkflow,
  getAttachedWorkflow,
} from "#hosts/macbook/files/pi/extensions/workflow/attached-workflow.ts"
import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { listStages, loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { formatCurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/current-stage.ts"
import { findInstructionsPath } from "#hosts/macbook/files/pi/extensions/workflow/instructions.ts"
import type { UnfinishedWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/saved-workflows.ts"
import {
  createWorkflow,
  isUnfinished,
  listWorkflowNames,
  loadWorkflow,
  toWorkflowName,
} from "#hosts/macbook/files/pi/extensions/workflow/saved-workflows.ts"

const USAGE = "Use /workflow start <name>, /workflow resume [name], or /workflow stop."
const WHITESPACE = /\s+/v

type Subcommand = (pi: ExtensionAPI, ctx: ExtensionCommandContext, input: string) => Promise<Result> | Result

const loadConfig = async (): Promise<Result<WorkflowConfig>> =>
  loadWorkflowConfig(path.join(getAgentDir(), "workflow.json"))

const formatError = (error: Error) => upperFirst(messageChain(error))

const warnAboutMissingInstructions = (pi: ExtensionAPI, ctx: ExtensionCommandContext, config: WorkflowConfig) => {
  const commands = pi.getCommands()
  const missingInstructions = listStages(config).flatMap((stage) =>
    stage.use.filter((name) => !findInstructionsPath(name, commands)).map((name) => `${name} (${stage.name})`),
  )
  if (missingInstructions.length === 0) return
  ctx.ui.notify(
    `Pi doesn't have these skills and prompts from workflow.json: ${missingInstructions.join(", ")}`,
    "warning",
  )
}

const start: Subcommand = async (pi, ctx, input): Promise<Result> => {
  if (!input) {
    ctx.ui.notify(USAGE, "info")
    return
  }
  const config = await loadConfig()
  if (isErr(config)) return config
  const name = toWorkflowName(input)
  if (isErr(name)) return name

  const workflowNames = await listWorkflowNames(ctx.cwd)
  if (workflowNames.includes(name)) {
    const takenWorkflow = await loadWorkflow(ctx.cwd, name, config)
    if (isErr(takenWorkflow)) return err(`failed to load '${name}', which already exists`, takenWorkflow)
    if (!isUnfinished(takenWorkflow))
      return err(`'${name}' already exists and is finished, use another name`, undefined)
    return err(`'${name}' already exists, use /workflow resume ${name} to pick it up`, undefined)
  }

  const createResult = await createWorkflow(ctx.cwd, name)
  if (isErr(createResult)) return createResult
  const workflow = await loadWorkflow(ctx.cwd, name, config)
  if (isErr(workflow)) return workflow

  attachWorkflow(pi, name)
  warnAboutMissingInstructions(pi, ctx, config)
  if (isUnfinished(workflow))
    ctx.ui.notify(`Started ${name}. The first stage is ${formatCurrentStage(workflow.currentStage)}.`, "info")
}

const findNamedWorkflow = async (
  ctx: ExtensionCommandContext,
  config: WorkflowConfig,
  input: string,
): Promise<Result<UnfinishedWorkflow>> => {
  const name = toWorkflowName(input)
  if (isErr(name)) return name
  const workflowNames = await listWorkflowNames(ctx.cwd)
  if (!workflowNames.includes(name)) return err(`there's no workflow named '${name}' here`, undefined)

  const workflow = await loadWorkflow(ctx.cwd, name, config)
  if (isErr(workflow)) return workflow
  if (!isUnfinished(workflow)) return err(`'${name}' is already finished`, undefined)
  return workflow
}

/** Returns `undefined` when there's nothing to pick or the list is dismissed. */
const chooseWorkflow = async (
  ctx: ExtensionCommandContext,
  config: WorkflowConfig,
): Promise<UnfinishedWorkflow | undefined> => {
  const workflowNames = await listWorkflowNames(ctx.cwd)
  const { values: workflows, errors = [] } = await filterMap(workflowNames, async (name) => {
    const workflow = await loadWorkflow(ctx.cwd, name, config)
    if (isErr(workflow)) return workflow
    return isUnfinished(workflow) ? workflow : undefined
  })
  for (const error of errors) ctx.ui.notify(formatError(error), "warning")
  if (workflows.length === 0 && errors.length === 0)
    ctx.ui.notify("There's no unfinished workflow here. Use /workflow start <name> to start one.", "info")
  if (workflows.length <= 1) return workflows[0]

  const choices = workflows.map(({ name, currentStage }) => `${name} (${formatCurrentStage(currentStage)})`)
  const choice = await ctx.ui.select("Which workflow?", choices)
  return workflows.find((_workflow, index) => choices[index] === choice)
}

const resume: Subcommand = async (pi, ctx, input): Promise<Result> => {
  const config = await loadConfig()
  if (isErr(config)) return config

  const workflow = input ? await findNamedWorkflow(ctx, config, input) : await chooseWorkflow(ctx, config)
  if (isErr(workflow)) return workflow
  if (!workflow) return

  attachWorkflow(pi, workflow.name)
  warnAboutMissingInstructions(pi, ctx, config)
  ctx.ui.notify(`Resumed ${workflow.name} at ${formatCurrentStage(workflow.currentStage)}.`, "info")
}

const stop: Subcommand = (pi, ctx) => {
  const name = getAttachedWorkflow(ctx)
  if (!name) {
    ctx.ui.notify("This session isn't on a workflow.", "info")
    return
  }

  detachWorkflow(pi)
  ctx.ui.notify(`Stopped ${name}.`, "info")
}

const SUBCOMMANDS = new Map<string, Subcommand>([
  ["start", start],
  ["resume", resume],
  ["stop", stop],
])

/** Leaves out a word that's already complete, because Enter would pick it again instead of running the command. */
const completeSubcommand = (prefix: string) =>
  [...SUBCOMMANDS.keys()]
    .filter((name) => name !== prefix && name.startsWith(prefix))
    .map((name) => ({ value: name, label: name }))

const workflowExtension = (pi: ExtensionAPI) => {
  pi.registerCommand("workflow", {
    description: "Start, resume, or stop a workflow",
    getArgumentCompletions: completeSubcommand,
    handler: async (args, ctx) => {
      const [subcommandName = "", ...inputWords] = args.trim().split(WHITESPACE)
      const subcommand = SUBCOMMANDS.get(subcommandName)
      if (!subcommand) {
        ctx.ui.notify(USAGE, "info")
        return
      }

      const result = await subcommand(pi, ctx, inputWords.join(" "))
      if (isErr(result)) ctx.ui.notify(formatError(result), "error")
    },
  })
}

export default workflowExtension
