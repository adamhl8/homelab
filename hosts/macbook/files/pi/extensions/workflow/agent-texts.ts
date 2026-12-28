import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent"
import { messageChain } from "ts-explicit-errors"

import type { ActiveRun } from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import { isNamed } from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import { findConfigStage, listAvailableNames } from "#hosts/macbook/files/pi/extensions/workflow/config-stages.ts"
import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { findInstructions } from "#hosts/macbook/files/pi/extensions/workflow/instructions.ts"
import { listPlaces } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

/** A message that tells the agent about the run. Pi shows the `customType` as its label. */
export interface AgentText {
  customType: "workflow-prompt" | "workflow-stage" | "workflow-stop"
  content: string
}

export const STOP_TEXT: AgentText = {
  customType: "workflow-stop",
  content: "The workflow run has stopped. Its instructions above no longer apply.",
}

export const buildPromptText = (workflowName: string, prompt: string): AgentText => ({
  customType: "workflow-prompt",
  content: `For every stage of the workflow "${workflowName}":\n\n${prompt}`,
})

/** Takes the place of the stage's text, so the agent can tell the user what's wrong. */
export const buildErrorText = (error: Error): AgentText => ({
  customType: "workflow-stage",
  content: `The user has to fix this before the run can go on: ${messageChain(error)}`,
})

const formatNext = (run: ActiveRun): string => {
  const { progress, currentStage } = run
  const places = listPlaces(progress)
  const currentIndex = places.findIndex((place) => place.kind === "stage" && place.stage === currentStage.stage)
  for (const place of places.slice(currentIndex + 1)) {
    if (place.kind === "stage") return `Next: ${place.label}.`
    if (place.kind === "loop" && place.loop.items.length === 0) {
      const parent = place.itemLabel ? ` in ${place.itemLabel}` : ""
      return `Next: the first ${place.loop.forEach}${parent}, which hasn't been added yet.`
    }
  }
  return "This is the last stage."
}

const formatInstructions = (use: string, commands: SlashCommandInfo[]): string => {
  const { name, args, path } = findInstructions(use, commands)
  if (!path) return `Pi doesn't have "${name}", which this stage uses.`
  const lines = [`Read and follow: ${path}`]
  if (args) lines.push(`Its arguments: ${args}`)
  return lines.join("\n")
}

const NAME_REMINDER = `This run doesn't have a name or a folder yet. Name it with the \`workflow\` tool's \`name\` action as soon as it's clear what it's about, and before you go to the next stage or finish the run. Use two to four words with dashes between them that say what the work is, like "csv-export". If the user gives you a name, use that one.`

const formatName = (run: ActiveRun): string => {
  if (!isNamed(run)) return NAME_REMINDER
  return `This run is named "${run.name}". Its folder is ${run.dir}`
}

const MISSING_STAGE = { prompt: "The workflow's config doesn't have this stage anymore.", use: [] }

export const buildStageText = (run: ActiveRun, config: WorkflowConfig, commands: SlashCommandInfo[]): AgentText => {
  const { workflow, currentStage } = run
  const { label, stage, itemTitles } = currentStage
  const titles = itemTitles.length === 0 ? "" : ` (${itemTitles.join(" > ")})`
  const position = [`Workflow "${workflow}", now at ${label}${titles}.`, formatNext(run), formatName(run)]

  const isOneOff = stage.prompt !== undefined
  const { prompt, use } = isOneOff
    ? { prompt: stage.prompt, use: [] }
    : (findConfigStage(config, currentStage) ?? MISSING_STAGE)
  const instructions = use.map((entry) => formatInstructions(entry, commands))
  const availableNames = listAvailableNames(config, currentStage)
  const available = availableNames.length === 0 ? "" : `Stages you can add here: ${availableNames.join(", ")}`

  return {
    customType: "workflow-stage",
    content: [position.join("\n"), prompt, instructions.join("\n"), available].filter(Boolean).join("\n\n"),
  }
}
