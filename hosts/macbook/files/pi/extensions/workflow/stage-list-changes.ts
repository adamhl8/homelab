import type { Result } from "ts-explicit-errors"
import { err, isErr } from "ts-explicit-errors"

import { findConfigEntries, listAvailableNames } from "#hosts/macbook/files/pi/extensions/workflow/config-stages.ts"
import type { Entry, WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { isLoop } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import type { Item, ListEntry, Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import { isListedLoop } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import type { ItemPlace, StagePlace } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"
import {
  findCurrentStage,
  formatStageLabel,
  listPlaces,
  listStagePlaces,
} from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

/** The items to add. They go at the end of the top-level loop, unless `in`, `before`, or `after` names an item. */
export interface NewItems {
  items: NewItem[]
  in?: string
  before?: string
  after?: string
}

interface NewItem {
  title: string
  items?: NewItem[]
}

/** The stage to add. It comes from the config, unless it has a `prompt` of its own. */
export type NewStage = { stage: string; prompt?: string } & ({ before: string } | { after: string })

const findStage = (progress: Progress, label: string): Result<StagePlace> => {
  const place = listStagePlaces(progress).find((stagePlace) => stagePlace.label === label)
  return place ?? err(`there's no stage named '${label}'`, undefined)
}

const findItem = (progress: Progress, label: string): Result<ItemPlace> => {
  const place = listPlaces(progress).find((itemPlace) => itemPlace.kind === "item" && itemPlace.label === label)
  return place?.kind === "item" ? place : err(`there's no item named '${label}'`, undefined)
}

const createStageList = (entries: Entry[]): ListEntry[] =>
  entries.flatMap((entry): ListEntry[] => {
    if (isLoop(entry)) return [{ forEach: entry.forEach, items: [] }]
    return entry.optional ? [] : [{ name: entry.name, done: false, current: false }]
  })

export const startProgress = (config: WorkflowConfig): Progress => {
  const stages = createStageList(config.stages)
  const [firstStage] = listStagePlaces({ stages })
  if (firstStage) firstStage.stage.current = true
  return { stages }
}

const leaveCurrentStage = (progress: Progress, isDone: boolean) => {
  const currentStage = findCurrentStage(progress)
  if (!currentStage) return
  currentStage.stage.current = false
  if (isDone) currentStage.stage.done = true
}

export const goToStage = (progress: Progress, target: { stage: string; skipped?: boolean }): Result<Progress> => {
  const changedProgress = structuredClone(progress)
  const place = findStage(changedProgress, target.stage)
  if (isErr(place)) return place

  const stages = listStagePlaces(changedProgress).map(({ stage }) => stage)
  const isForward = stages.indexOf(place.stage) > stages.findIndex(({ current }) => current)
  leaveCurrentStage(changedProgress, isForward && !target.skipped)
  place.stage.current = true
  return changedProgress
}

export const finishWorkflow = (progress: Progress, options: { skipped?: boolean }): Progress => {
  const changedProgress = structuredClone(progress)
  leaveCurrentStage(changedProgress, !options.skipped)
  return changedProgress
}

const createItems = (newItems: NewItem[], config: WorkflowConfig, depth: number): Result<Item[]> => {
  const entries = findConfigEntries(config, depth + 1)
  if (!entries) return err("the workflow's config doesn't have a loop there anymore", undefined)

  const items: Item[] = []
  for (const { title, items: nestedItems = [] } of newItems) {
    const stages = createStageList(entries)
    if (nestedItems.length > 0) {
      const loop = stages.find(isListedLoop)
      if (!loop) return err(`'${title}' can't have items in it`, undefined)
      const createdItems = createItems(nestedItems, config, depth + 1)
      if (isErr(createdItems)) return createdItems
      loop.items = createdItems
    }
    items.push({ title, stages })
  }
  return items
}

interface ItemSlot {
  siblings: Item[]
  index: number
  depth: number
}

const findItemSlot = (progress: Progress, newItems: NewItems): Result<ItemSlot> => {
  const neighborLabel = newItems.before ?? newItems.after
  if (neighborLabel !== undefined) {
    const neighbor = findItem(progress, neighborLabel)
    if (isErr(neighbor)) return neighbor
    const { item, siblings, depth } = neighbor
    const neighborIndex = siblings.indexOf(item)
    return { siblings, index: newItems.before === undefined ? neighborIndex + 1 : neighborIndex, depth }
  }

  const parent = newItems.in === undefined ? undefined : findItem(progress, newItems.in)
  if (isErr(parent)) return parent
  const loop = (parent?.item ?? progress).stages.find(isListedLoop)
  if (!loop) return err(`${parent?.label ?? "the workflow"} can't have items in it`, undefined)
  return { siblings: loop.items, index: loop.items.length, depth: parent ? parent.depth + 1 : 0 }
}

export const addItems = (progress: Progress, newItems: NewItems, config: WorkflowConfig): Result<Progress> => {
  const changedProgress = structuredClone(progress)
  const slot = findItemSlot(changedProgress, newItems)
  if (isErr(slot)) return slot
  const items = createItems(newItems.items, config, slot.depth)
  if (isErr(items)) return items
  slot.siblings.splice(slot.index, 0, ...items)
  return changedProgress
}

export const renameItem = (progress: Progress, target: { item: string; title: string }): Result<Progress> => {
  const changedProgress = structuredClone(progress)
  const place = findItem(changedProgress, target.item)
  if (isErr(place)) return place
  place.item.title = target.title
  return changedProgress
}

export const addStage = (progress: Progress, newStage: NewStage, config: WorkflowConfig): Result<Progress> => {
  const { stage: name, prompt } = newStage
  const isBefore = "before" in newStage
  const changedProgress = structuredClone(progress)
  const neighbor = findStage(changedProgress, isBefore ? newStage.before : newStage.after)
  if (isErr(neighbor)) return neighbor

  const { siblings, itemLabel } = neighbor
  const isTaken = siblings.some((entry) => !isListedLoop(entry) && entry.name === name)
  if (isTaken) return err(`there's already a '${formatStageLabel(itemLabel, name)}'`, undefined)

  if (prompt === undefined) {
    const availableNames = listAvailableNames(config, neighbor)
    if (!availableNames.includes(name)) {
      const problem = `the workflow's config doesn't have a stage named '${name}' there`
      const hint = availableNames.length === 0 ? "" : `. Stages you can add there: ${availableNames.join(", ")}`
      return err(`${problem}${hint}`, undefined)
    }
  }

  const neighborIndex = siblings.indexOf(neighbor.stage)
  const stage = { name, done: false, current: false, ...(prompt !== undefined && { prompt }) }
  siblings.splice(isBefore ? neighborIndex : neighborIndex + 1, 0, stage)
  return changedProgress
}

export const removeStage = (progress: Progress, label: string): Result<Progress> => {
  const changedProgress = structuredClone(progress)
  const place = findStage(changedProgress, label)
  if (isErr(place)) return place
  const { stage, siblings } = place
  if (stage.current) return err(`${label} is the current stage, go to another one first`, undefined)
  siblings.splice(siblings.indexOf(stage), 1)
  return changedProgress
}

export const removeItem = (progress: Progress, label: string): Result<Progress> => {
  const changedProgress = structuredClone(progress)
  const place = findItem(changedProgress, label)
  if (isErr(place)) return place
  const { item, siblings } = place
  if (findCurrentStage(item)) return err(`${label} has the current stage in it, go to another one first`, undefined)
  siblings.splice(siblings.indexOf(item), 1)
  return changedProgress
}
