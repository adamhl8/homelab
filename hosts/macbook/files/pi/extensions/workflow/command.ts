import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import type { Result } from "ts-explicit-errors"
import { err, filterMap, isErr } from "ts-explicit-errors"

import { formatError } from "#hosts/macbook/files/pi/extensions/shared/format-error.ts"
import type { WorkflowSession } from "#hosts/macbook/files/pi/extensions/workflow/attached-workflow.ts"
import {
  attachWorkflow,
  detachWorkflow,
  loadAttachedWorkflow,
} from "#hosts/macbook/files/pi/extensions/workflow/attached-workflow.ts"
import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { listStages, loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { findInstructions } from "#hosts/macbook/files/pi/extensions/workflow/instructions.ts"
import type { UnfinishedWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/saved-workflows.ts"
import {
  createWorkflow,
  isUnfinished,
  listWorkflowNames,
  loadWorkflow,
  toWorkflowName,
} from "#hosts/macbook/files/pi/extensions/workflow/saved-workflows.ts"
import { startProgress } from "#hosts/macbook/files/pi/extensions/workflow/stage-list-changes.ts"

const USAGE = "Use /workflow start <name>, /workflow resume [name], or /workflow stop."
const WHITESPACE = /\s+/v

type Subcommand = (session: WorkflowSession, input: string) => Promise<Result>

const warnAboutMissingInstructions = (session: WorkflowSession, config: WorkflowConfig) => {
  const { pi, ctx } = session
  const commands = pi.getCommands()
  const missingInstructions = listStages(config.stages).flatMap((stage) =>
    stage.use.flatMap((use) => {
      const { name, path } = findInstructions(use, commands)
      return path === undefined ? [`${name} (${stage.name})`] : []
    }),
  )
  if (missingInstructions.length === 0) return
  ctx.ui.notify(
    `Pi doesn't have these skills and prompts from workflow.json: ${missingInstructions.join(", ")}`,
    "warning",
  )
}

const start: Subcommand = async (session, input): Promise<Result> => {
  const { pi, ctx } = session
  if (!input) {
    ctx.ui.notify(USAGE, "info")
    return
  }
  const config = await loadWorkflowConfig()
  if (isErr(config)) return config
  const name = toWorkflowName(input)
  if (isErr(name)) return name

  const workflowNames = await listWorkflowNames(ctx.cwd)
  if (workflowNames.includes(name))
    return err(`'${name}' already exists, use another name or /workflow resume ${name}`, undefined)
  const createResult = await createWorkflow(ctx.cwd, name, startProgress(config))
  if (isErr(createResult)) return createResult

  attachWorkflow(pi, name)
  warnAboutMissingInstructions(session, config)
  ctx.ui.notify(`Started ${name}.`, "info")
}

const findNamedWorkflow = async (ctx: ExtensionContext, input: string): Promise<Result<UnfinishedWorkflow>> => {
  const name = toWorkflowName(input)
  if (isErr(name)) return name
  const workflowNames = await listWorkflowNames(ctx.cwd)
  if (!workflowNames.includes(name)) return err(`there's no workflow named '${name}' here`, undefined)

  const workflow = await loadWorkflow(ctx.cwd, name)
  if (isErr(workflow)) return workflow
  if (!isUnfinished(workflow)) return err(`'${name}' is already finished`, undefined)
  return workflow
}

const chooseWorkflow = async (ctx: ExtensionContext): Promise<UnfinishedWorkflow | undefined> => {
  const workflowNames = await listWorkflowNames(ctx.cwd)
  const { values: workflows, errors = [] } = await filterMap(workflowNames, async (name) => {
    const workflow = await loadWorkflow(ctx.cwd, name)
    if (isErr(workflow)) return workflow
    return isUnfinished(workflow) ? workflow : undefined
  })
  for (const error of errors) ctx.ui.notify(formatError(error), "warning")
  if (workflows.length === 0 && errors.length === 0)
    ctx.ui.notify("There's no unfinished workflow here. Use /workflow start <name> to start one.", "info")
  if (workflows.length <= 1) return workflows[0]

  const choices = workflows.map(({ name, currentStage }) => `${name} (${currentStage.label})`)
  const choice = await ctx.ui.select("Which workflow?", choices)
  return workflows.find((_workflow, index) => choices[index] === choice)
}

const resume: Subcommand = async (session, input): Promise<Result> => {
  const { pi, ctx } = session
  const config = await loadWorkflowConfig()
  if (isErr(config)) return config

  const workflow = input ? await findNamedWorkflow(ctx, input) : await chooseWorkflow(ctx)
  if (isErr(workflow)) return workflow
  if (!workflow) return

  attachWorkflow(pi, workflow.name)
  warnAboutMissingInstructions(session, config)
  ctx.ui.notify(`Resumed ${workflow.name} at ${workflow.currentStage.label}.`, "info")
}

const stop: Subcommand = async (session): Promise<Result> => {
  const { pi, ctx } = session
  const workflow = await loadAttachedWorkflow(ctx)
  if (!workflow) {
    ctx.ui.notify("This session isn't on a workflow.", "info")
    return
  }

  // Stop one that can't be loaded too, so it can't get in the way.
  detachWorkflow(pi)
  ctx.ui.notify(isErr(workflow) ? "Stopped the workflow." : `Stopped ${workflow.name}.`, "info")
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

export const registerWorkflowCommand = (pi: ExtensionAPI, onDone: (ctx: ExtensionContext) => Promise<void>): void => {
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

      const result = await subcommand({ pi, ctx }, inputWords.join(" "))
      if (isErr(result)) ctx.ui.notify(formatError(result), "error")
      await onDone(ctx)
    },
  })
}
