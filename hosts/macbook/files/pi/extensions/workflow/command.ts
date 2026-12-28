import process from "node:process"

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import type { Result } from "ts-explicit-errors"
import { err, isErr } from "ts-explicit-errors"

import { formatError } from "#hosts/macbook/files/pi/extensions/shared/format-error.ts"
import type { ActiveRun, WorkflowSession } from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import {
  attachRun,
  createAttachedRun,
  detachRun,
  getAttachment,
  isNamed,
  loadAttachedRun,
} from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { listStages } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { findInstructions } from "#hosts/macbook/files/pi/extensions/workflow/instructions.ts"
import { findName, suggestNames } from "#hosts/macbook/files/pi/extensions/workflow/names.ts"
import type { NewRun, UnfinishedRun } from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"
import {
  checkRunName,
  isUnfinished,
  listRunNames,
  loadRun,
  loadUnfinishedRuns,
} from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"
import { startProgress } from "#hosts/macbook/files/pi/extensions/workflow/stage-list-changes.ts"
import {
  getWorkflowsDir,
  listWorkflowNames,
  loadWorkflow,
} from "#hosts/macbook/files/pi/extensions/workflow/workflows.ts"

const USAGE = "Use /workflow start [workflow] [name], /workflow resume [name], or /workflow stop."
const WHITESPACE = /\s+/v

interface Subcommand {
  handle: SubcommandHandler
  /** Lists the names to suggest for the word after the subcommand. */
  listNames: (projectDir: string) => string[] | Promise<string[]>
}

type SubcommandHandler = (session: WorkflowSession, words: string[]) => Promise<Result>

const warnAboutMissingInstructions = (session: WorkflowSession, workflow: string, config: WorkflowConfig) => {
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
    `Pi doesn't have these skills and prompts from ${workflow}.yaml: ${missingInstructions.join(", ")}`,
    "warning",
  )
}

const chooseWorkflow = async (ctx: ExtensionContext, workflowNames: string[]): Promise<string | undefined> => {
  if (workflowNames.length <= 1) return workflowNames[0]
  return ctx.ui.select("Which workflow?", workflowNames)
}

const findWorkflow = (workflowNames: string[], typedName: string): Result<string> => {
  const workflow = findName(workflowNames, typedName)
  if (workflow !== undefined) return workflow
  return err(`there's no workflow named '${typedName}', use one of these: ${workflowNames.join(", ")}`, undefined)
}

const startNamedRun = async (session: WorkflowSession, newRun: NewRun): Promise<Result<string>> => {
  const createResult = await createAttachedRun(session, newRun)
  if (isErr(createResult)) return createResult
  return `Started ${newRun.name}.`
}

const startUnnamedRun = (session: WorkflowSession, workflow: string): Result<string> => {
  const { pi, ctx } = session
  const attachment = getAttachment(ctx)
  // Refuse a second one, because the agent gets the same texts for both and can't tell them apart.
  if (attachment && "workflow" in attachment && attachment.workflow === workflow) {
    const hint = `use /workflow start ${workflow} <name> to name it`
    return err(`this session is already on a run of '${workflow}' without a name, ${hint}`, undefined)
  }

  attachRun(pi, { workflow })
  return `Started ${workflow}. The run doesn't have a name yet.`
}

const start: SubcommandHandler = async (session, words): Promise<Result> => {
  const { ctx } = session
  const [typedWorkflow, ...nameWords] = words
  const workflowNames = await listWorkflowNames()
  if (workflowNames.length === 0)
    return err(`there are no workflows, add one as a .yaml file in '${getWorkflowsDir()}'`, undefined)
  const workflow =
    typedWorkflow === undefined ? await chooseWorkflow(ctx, workflowNames) : findWorkflow(workflowNames, typedWorkflow)
  if (isErr(workflow)) return workflow
  if (workflow === undefined) return
  const config = await loadWorkflow(workflow)
  if (isErr(config)) return config

  const name = nameWords.join(" ")
  const progress = startProgress(config)
  const message =
    name === "" ? startUnnamedRun(session, workflow) : await startNamedRun(session, { name, workflow, progress })
  if (isErr(message)) return message
  warnAboutMissingInstructions(session, workflow, config)
  ctx.ui.notify(message, "info")
}

const findNamedRun = async (ctx: ExtensionContext, name: string): Promise<Result<UnfinishedRun>> => {
  const checkResult = checkRunName(name)
  if (isErr(checkResult)) return checkResult
  const runNames = await listRunNames(ctx.cwd)
  const savedName = findName(runNames, name)
  if (savedName === undefined) return err(`there's no run named '${name}' here`, undefined)

  const run = await loadRun(ctx.cwd, savedName)
  if (isErr(run)) return run
  if (!isUnfinished(run)) return err(`'${savedName}' is already finished`, undefined)
  return run
}

const chooseRun = async (ctx: ExtensionContext): Promise<UnfinishedRun | undefined> => {
  const { values: runs, errors = [] } = await loadUnfinishedRuns(ctx.cwd)
  for (const error of errors) ctx.ui.notify(formatError(error), "warning")
  if (runs.length === 0 && errors.length === 0)
    ctx.ui.notify("There's no unfinished run here. Use /workflow start to start one.", "info")
  if (runs.length <= 1) return runs[0]

  const choices = runs.map(({ name, workflow, currentStage }) => `${name} (${workflow}, ${currentStage.label})`)
  const choice = await ctx.ui.select("Which run?", choices)
  return runs.find((_run, index) => choices[index] === choice)
}

const listUnfinishedRunNames = async (projectDir: string): Promise<string[]> => {
  const { values: runs } = await loadUnfinishedRuns(projectDir)
  return runs.map(({ name }) => name)
}

const resume: SubcommandHandler = async (session, words): Promise<Result> => {
  const { pi, ctx } = session
  const run = words.length === 0 ? await chooseRun(ctx) : await findNamedRun(ctx, words.join(" "))
  if (isErr(run)) return run
  if (!run) return
  const config = await loadWorkflow(run.workflow)
  if (isErr(config)) return config

  attachRun(pi, { name: run.name })
  warnAboutMissingInstructions(session, run.workflow, config)
  ctx.ui.notify(`Resumed ${run.name} at ${run.currentStage.label}.`, "info")
}

const formatStopped = (run: Result<ActiveRun>): string => {
  if (isErr(run)) return "Stopped the run."
  if (isNamed(run)) return `Stopped ${run.name}.`
  return `Stopped ${run.workflow}. The run had no name, so there's nothing to resume.`
}

const stop: SubcommandHandler = async (session): Promise<Result> => {
  const { pi, ctx } = session
  const run = await loadAttachedRun(ctx)
  if (!run) {
    ctx.ui.notify("This session isn't on a workflow run.", "info")
    return
  }

  // Stop one that can't be loaded too, so it can't get in the way.
  detachRun(pi)
  ctx.ui.notify(formatStopped(run), "info")
}

const SUBCOMMANDS = new Map<string, Subcommand>([
  ["start", { handle: start, listNames: listWorkflowNames }],
  ["resume", { handle: resume, listNames: listUnfinishedRunNames }],
  ["stop", { handle: stop, listNames: () => [] }],
])

const completeArguments = async (text: string, projectDir: string) => {
  const [subcommandName = "", typedName, ...extraWords] = text.trimStart().split(WHITESPACE)
  if (typedName === undefined)
    return suggestNames([...SUBCOMMANDS.keys()], subcommandName).map((name) => ({ value: name, label: name }))

  const subcommand = SUBCOMMANDS.get(subcommandName)
  if (!subcommand || extraWords.length > 0) return []
  const names = await subcommand.listNames(projectDir)
  // Put the subcommand in `value`, because Pi replaces everything after `/workflow` with it.
  return suggestNames(names, typedName).map((name) => ({ value: `${subcommandName} ${name}`, label: name }))
}

export const registerWorkflowCommand = (pi: ExtensionAPI, onDone: (ctx: ExtensionContext) => Promise<void>): void => {
  let projectDir = process.cwd()
  // Save `ctx.cwd`, because Pi gives `getArgumentCompletions` only the typed text.
  // `process.cwd()` is the wrong folder when the session belongs to another project.
  pi.on("session_start", (_event, ctx) => {
    projectDir = ctx.cwd
  })

  pi.registerCommand("workflow", {
    description: "Start, resume, or stop a workflow",
    getArgumentCompletions: async (text) => completeArguments(text, projectDir),
    handler: async (args, ctx) => {
      const [subcommandName = "", ...words] = args.trim().split(WHITESPACE)
      const subcommand = SUBCOMMANDS.get(subcommandName)
      if (!subcommand) {
        ctx.ui.notify(USAGE, "info")
        return
      }

      const result = await subcommand.handle({ pi, ctx }, words)
      if (isErr(result)) ctx.ui.notify(formatError(result), "error")
      await onDone(ctx)
    },
  })
}
