import path from "node:path"

import { getAgentDir } from "@earendil-works/pi-coding-agent"
import type { ArkErrors, Traversal } from "arktype"
import { type } from "arktype"
import type { Result } from "ts-explicit-errors"
import { filterMap, isErr } from "ts-explicit-errors"

import { loadText, loadYaml } from "#hosts/macbook/files/pi/extensions/shared/load-data.ts"

export interface WorkflowConfig {
  /** What the agent has to know in every stage. */
  prompt?: string
  stages: Entry[]
}

export type Entry = Stage | Loop

/** Stages that repeat for each item, like each piece of a feature. */
export interface Loop {
  forEach: string
  stages: Entry[]
}

export type Stage = typeof stageSchema.infer

const stageSchema = type({
  "+": "reject",
  name: "string.nonblank",
  "prompt?": "string.nonblank",
  use: "string.nonblank[] = []",
  optional: "boolean = false",
}).narrow(({ prompt, use }, ctx) => {
  if (prompt !== undefined || use.length > 0) return true
  return ctx.reject({ expected: "set when `use` is empty", relativePath: ["prompt"] })
})

export const isLoop = (entry: Entry): entry is Loop => "forEach" in entry

// Pick the schema by the entry's keys, because a union of the two blames a typo in a stage on a missing `forEach`.
const entrySchema = type("object").pipe((entry): Entry | ArkErrors => {
  const isLoopInput = "forEach" in entry || "stages" in entry
  // oxlint-disable-next-line no-use-before-define - A loop holds entries, so one of the two schemas has to come first
  return isLoopInput ? loopSchema(entry) : stageSchema(entry)
})

const checkList = (entries: Entry[], ctx: Traversal): boolean => {
  const hasRequiredEntry = entries.some((entry) => isLoop(entry) || !entry.optional)
  if (!hasRequiredEntry) return ctx.mustBe("a list with an entry that isn't an optional stage")

  const names = entries.map((entry) => (isLoop(entry) ? undefined : entry.name))
  const repeatedIndex = names.findIndex((name, index) => name !== undefined && names.indexOf(name) !== index)
  if (repeatedIndex !== -1) return ctx.reject({ expected: "unique in its list", relativePath: [repeatedIndex, "name"] })

  // Allow one loop in a list, so a label like `1a` always means one item.
  const firstLoopIndex = entries.findIndex(isLoop)
  const lastLoopIndex = entries.findLastIndex(isLoop)
  if (firstLoopIndex === lastLoopIndex) return true
  return ctx.reject({ expected: "a stage, because its list already has a loop", relativePath: [lastLoopIndex] })
}

const listSchema = entrySchema.array().narrow(checkList)

const loopSchema = type({ "+": "reject", forEach: "string.nonblank", stages: listSchema })

export const listStages = (entries: Entry[]): Stage[] =>
  entries.flatMap((entry) => (isLoop(entry) ? listStages(entry.stages) : [entry]))

const workflowConfigSchema = type({ "+": "reject", "prompt?": "string.nonblank", stages: listSchema }).narrow(
  ({ stages: [firstEntry] }, ctx) => {
    if (firstEntry && !isLoop(firstEntry) && !firstEntry.optional) return true
    return ctx.reject({ expected: "a stage that isn't optional", relativePath: ["stages", 0] })
  },
)

const PROMPT_PATH = /^.*\.md$/v
const promptSchema = type("string.nonblank")

const loadPrompt = async (prompt: string, configDir: string): Promise<Result<string>> => {
  // Trim the line break that a YAML block puts after its text.
  const trimmedPrompt = prompt.trim()
  if (!PROMPT_PATH.test(trimmedPrompt)) return prompt
  return loadText(path.resolve(configDir, trimmedPrompt), promptSchema, "prompt")
}

/** Replaces each prompt that's a path with the text of its file. */
const loadPromptFiles = async (config: WorkflowConfig, configDir: string): Promise<Result> => {
  const promptOwners = [config, ...listStages(config.stages)]
  const { errors = [] } = await filterMap(promptOwners, async (owner): Promise<Result> => {
    if (owner.prompt === undefined) return
    const prompt = await loadPrompt(owner.prompt, configDir)
    if (isErr(prompt)) return prompt
    owner.prompt = prompt
  })
  return errors[0]
}

export const loadWorkflowConfig = async (
  configPath = path.join(getAgentDir(), "workflow/workflow.yaml"),
): Promise<Result<WorkflowConfig>> => {
  const config = await loadYaml(configPath, workflowConfigSchema, "workflow config")
  if (isErr(config)) return config
  const promptsResult = await loadPromptFiles(config, path.dirname(configPath))
  if (isErr(promptsResult)) return promptsResult
  return config
}
