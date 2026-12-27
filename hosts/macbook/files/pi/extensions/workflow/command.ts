import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import type { Result } from "ts-explicit-errors"
import { err, filterMap, isErr } from "ts-explicit-errors"

import { formatError } from "#hosts/macbook/files/pi/extensions/shared/format-error.ts"
import type { WorkflowSession } from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import { attachRun, detachRun, loadAttachedRun } from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { listStages, loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { findInstructions } from "#hosts/macbook/files/pi/extensions/workflow/instructions.ts"
import type { UnfinishedRun } from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"
import {
  createRun,
  isUnfinished,
  listRunNames,
  loadRun,
  toRunName,
} from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"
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
    `Pi doesn't have these skills and prompts from workflow.yaml: ${missingInstructions.join(", ")}`,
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
  const name = toRunName(input)
  if (isErr(name)) return name

  const runNames = await listRunNames(ctx.cwd)
  if (runNames.includes(name))
    return err(`'${name}' already exists, use another name or /workflow resume ${name}`, undefined)
  const createResult = await createRun(ctx.cwd, name, startProgress(config))
  if (isErr(createResult)) return createResult

  attachRun(pi, name)
  warnAboutMissingInstructions(session, config)
  ctx.ui.notify(`Started ${name}.`, "info")
}

const findNamedRun = async (ctx: ExtensionContext, input: string): Promise<Result<UnfinishedRun>> => {
  const name = toRunName(input)
  if (isErr(name)) return name
  const runNames = await listRunNames(ctx.cwd)
  if (!runNames.includes(name)) return err(`there's no run named '${name}' here`, undefined)

  const run = await loadRun(ctx.cwd, name)
  if (isErr(run)) return run
  if (!isUnfinished(run)) return err(`'${name}' is already finished`, undefined)
  return run
}

const chooseRun = async (ctx: ExtensionContext): Promise<UnfinishedRun | undefined> => {
  const runNames = await listRunNames(ctx.cwd)
  const { values: runs, errors = [] } = await filterMap(runNames, async (name) => {
    const run = await loadRun(ctx.cwd, name)
    if (isErr(run)) return run
    return isUnfinished(run) ? run : undefined
  })
  for (const error of errors) ctx.ui.notify(formatError(error), "warning")
  if (runs.length === 0 && errors.length === 0)
    ctx.ui.notify("There's no unfinished run here. Use /workflow start <name> to start one.", "info")
  if (runs.length <= 1) return runs[0]

  const choices = runs.map(({ name, currentStage }) => `${name} (${currentStage.label})`)
  const choice = await ctx.ui.select("Which run?", choices)
  return runs.find((_run, index) => choices[index] === choice)
}

const resume: Subcommand = async (session, input): Promise<Result> => {
  const { pi, ctx } = session
  const config = await loadWorkflowConfig()
  if (isErr(config)) return config

  const run = input ? await findNamedRun(ctx, input) : await chooseRun(ctx)
  if (isErr(run)) return run
  if (!run) return

  attachRun(pi, run.name)
  warnAboutMissingInstructions(session, config)
  ctx.ui.notify(`Resumed ${run.name} at ${run.currentStage.label}.`, "info")
}

const stop: Subcommand = async (session): Promise<Result> => {
  const { pi, ctx } = session
  const run = await loadAttachedRun(ctx)
  if (!run) {
    ctx.ui.notify("This session isn't on a workflow run.", "info")
    return
  }

  // Stop one that can't be loaded too, so it can't get in the way.
  detachRun(pi)
  ctx.ui.notify(isErr(run) ? "Stopped the run." : `Stopped ${run.name}.`, "info")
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
