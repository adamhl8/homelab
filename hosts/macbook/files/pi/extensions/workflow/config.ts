import type { ArkErrors, Traversal } from "arktype"
import { type } from "arktype"
import type { Result } from "ts-explicit-errors"

import { loadJson } from "#hosts/macbook/files/pi/extensions/workflow/load-json.ts"

export interface WorkflowConfig {
  stages: Entry[]
}

export type Entry = Stage | Loop

/** Stages that repeat for each item, like each piece of a feature. */
export interface Loop {
  forEach: string
  compact: boolean
  stages: Entry[]
}

export type Stage = typeof stageSchema.infer

const conditionSchema = type("'approved' | 'agent'").or({ "+": "reject", command: "string.nonblank" })

const stageSchema = type({
  "+": "reject",
  name: "string.nonblank",
  "prompt?": "string.nonblank",
  use: "string.nonblank[] = []",
  doneWhen: conditionSchema.array().atLeastLength(1),
  optional: "boolean = false",
  compact: "boolean = false",
  "commit?": "'wip' | 'squash'",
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
  if (repeatedIndex === -1) return true
  return ctx.reject({ expected: "unique in its list", relativePath: [repeatedIndex, "name"] })
}

const listSchema = entrySchema.array().narrow(checkList)

const loopSchema = type({
  "+": "reject",
  forEach: "string.nonblank",
  compact: "boolean = false",
  stages: listSchema,
})

interface PlacedEntry {
  entry: Entry
  path: PropertyKey[]
}

/** Lists every entry in the order it runs, with the ones inside a loop right after it. */
const flattenEntries = (entries: Entry[], parentPath: PropertyKey[]): PlacedEntry[] =>
  entries.flatMap((entry, index) => {
    const path = [...parentPath, "stages", index]
    const nestedEntries = isLoop(entry) ? flattenEntries(entry.stages, path) : []
    return [{ entry, path }, ...nestedEntries]
  })

export const listStages = (config: WorkflowConfig): Stage[] =>
  flattenEntries(config.stages, []).flatMap(({ entry }) => (isLoop(entry) ? [] : [entry]))

const checkConfig = (config: WorkflowConfig, ctx: Traversal): boolean => {
  const [firstEntry] = config.stages
  if (firstEntry && (isLoop(firstEntry) || firstEntry.optional))
    return ctx.reject({ expected: "a stage that isn't optional", relativePath: ["stages", 0] })

  const placedEntries = flattenEntries(config.stages, [])

  const loops = placedEntries.flatMap(({ entry, path }) => (isLoop(entry) ? [{ name: entry.forEach, path }] : []))
  const repeatedLoop = loops.find(({ name }, index) => loops.findIndex((loop) => loop.name === name) !== index)
  if (repeatedLoop)
    return ctx.reject({ expected: "unique in the config", relativePath: [...repeatedLoop.path, "forEach"] })

  const stages = placedEntries.flatMap(({ entry, path }) => (isLoop(entry) ? [] : [{ ...entry, path }]))
  const lastSquashIndex = stages.findLastIndex(({ commit, optional }) => commit === "squash" && !optional)
  const unsquashedStage = stages.slice(lastSquashIndex + 1).find(({ commit }) => commit === "wip")
  if (!unsquashedStage) return true
  return ctx.reject({
    expected: "followed by a squash stage that isn't optional",
    relativePath: [...unsquashedStage.path, "commit"],
  })
}

const workflowConfigSchema = type({ "+": "reject", stages: listSchema }).narrow(checkConfig)

export const loadWorkflowConfig = async (configPath: string): Promise<Result<WorkflowConfig>> =>
  loadJson(configPath, workflowConfigSchema, "workflow config")
