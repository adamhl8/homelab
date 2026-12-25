import type { Entry, Stage, WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { isLoop } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"

export interface CurrentStage {
  stage: Stage
  /** The items the stage is in, outermost first. */
  items: CurrentItem[]
}

interface CurrentItem {
  forEach: string
  index: number
  title: string
}

const findUnfinishedStage = (
  entries: Entry[],
  progress: Progress,
  parentItems: CurrentItem[],
): CurrentStage | undefined => {
  if (progress.done) return

  for (const entry of entries) {
    if (isLoop(entry)) {
      const { forEach, stages } = entry
      for (const [index, item] of (progress.items[forEach] ?? []).entries()) {
        const currentStage = findUnfinishedStage(stages, item, [...parentItems, { forEach, index, title: item.title }])
        if (currentStage) return currentStage
      }
      continue
    }

    const status = progress.stages[entry.name]
    const isUnfinished = status === "requested" || (status === undefined && !entry.optional)
    if (isUnfinished) return { stage: entry, items: parentItems }
  }
  return undefined
}

/** Returns `undefined` when the workflow is finished. */
export const findCurrentStage = (config: WorkflowConfig, progress: Progress): CurrentStage | undefined =>
  findUnfinishedStage(config.stages, progress, [])

const LETTERS = "abcdefghijklmnopqrstuvwxyz"

/** Counts in letters from 0, so `z` is followed by `aa`. */
const toLetters = (index: number): string => {
  const lastLetter = LETTERS.charAt(index % LETTERS.length)
  const leadingCount = Math.floor(index / LETTERS.length)
  return leadingCount === 0 ? lastLetter : `${toLetters(leadingCount - 1)}${lastLetter}`
}

/** Formats where nested items are, like `3c1`. Numbers and letters take turns so each level is easy to tell apart. */
const formatLabel = (items: CurrentItem[]) =>
  items.map(({ index }, depth) => (depth % 2 === 0 ? String(index + 1) : toLetters(index))).join("")

export const formatCurrentStage = (currentStage: CurrentStage): string => {
  const { stage, items } = currentStage
  return items.length === 0 ? stage.name : `${formatLabel(items)} ${stage.name}`
}
