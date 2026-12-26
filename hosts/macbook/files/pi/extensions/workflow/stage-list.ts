import type {
  Item,
  ListEntry,
  ListedLoop,
  ListedStage,
  Progress,
} from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import { isListedLoop } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"

export type Place = StagePlace | ItemPlace | LoopPlace

export interface StagePlace {
  /** The stage's name with its item in front, like `1a Build`. */
  label: string
  kind: "stage"
  stage: ListedStage
  siblings: ListEntry[]
  /** The label of the item the stage is in, or an empty string at the top level. */
  itemLabel: string
  /** The titles of the items it's inside, outermost first. */
  itemTitles: string[]
  depth: number
}

export interface ItemPlace {
  /** The numbers and letters of the item and the ones around it, like `1a`. */
  label: string
  kind: "item"
  item: Item
  siblings: Item[]
  /** The label of the item around it, or an empty string at the top level. */
  itemLabel: string
  depth: number
}

interface LoopPlace {
  kind: "loop"
  loop: ListedLoop
  itemLabel: string
  depth: number
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz"

/** Counts in letters from 0, so `z` is followed by `aa`. */
const toLetters = (index: number): string => {
  const lastLetter = LETTERS.charAt(index % LETTERS.length)
  const leadingCount = Math.floor(index / LETTERS.length)
  return leadingCount === 0 ? lastLetter : `${toLetters(leadingCount - 1)}${lastLetter}`
}

export const formatStageLabel = (itemLabel: string, stageName: string): string => `${itemLabel} ${stageName}`.trim()

const listPlacesIn = (entries: ListEntry[], itemLabel: string, itemTitles: string[]): Place[] => {
  const depth = itemTitles.length
  return entries.flatMap((entry): Place[] => {
    if (!isListedLoop(entry)) {
      const label = formatStageLabel(itemLabel, entry.name)
      return [{ label, kind: "stage", stage: entry, siblings: entries, itemLabel, itemTitles, depth }]
    }

    const itemPlaces = entry.items.flatMap((item, index): Place[] => {
      // Take turns between numbers and letters, so each level is easy to tell apart.
      const position = depth % 2 === 0 ? String(index + 1) : toLetters(index)
      const label = `${itemLabel}${position}`
      const place: ItemPlace = { label, kind: "item", item, siblings: entry.items, itemLabel, depth }
      return [place, ...listPlacesIn(item.stages, label, [...itemTitles, item.title])]
    })
    return [{ kind: "loop", loop: entry, itemLabel, depth }, ...itemPlaces]
  })
}

export const listPlaces = (progress: Progress): Place[] => listPlacesIn(progress.stages, "", [])

export const listStagePlaces = (progress: Progress): StagePlace[] =>
  listPlaces(progress).filter((place) => place.kind === "stage")

export const findCurrentStage = (progress: Progress): StagePlace | undefined =>
  listStagePlaces(progress).find(({ stage }) => stage.current)

const formatStage = (name: string, stage: ListedStage) => {
  const marks = [stage.done && "done", stage.current && "current"].filter(Boolean)
  return marks.length === 0 ? name : `${name} (${marks.join(", ")})`
}

const fitsOnOneLine = (stages: ListEntry[]): stages is ListedStage[] => !stages.some(isListedLoop)

const formatPlace = (place: Place): string | undefined => {
  if (place.kind === "loop") return place.loop.items.length === 0 ? `(no ${place.loop.forEach} yet)` : undefined
  if (place.kind === "stage") {
    const isOnItemLine = place.depth > 0 && fitsOnOneLine(place.siblings)
    return isOnItemLine ? undefined : formatStage(place.label, place.stage)
  }

  const { label, item } = place
  const heading = `${label} ${item.title}`
  if (item.stages.length === 0 || !fitsOnOneLine(item.stages)) return heading
  return `${heading}: ${item.stages.map((stage) => formatStage(stage.name, stage)).join(", ")}`
}

export const formatStageList = (progress: Progress): string =>
  listPlaces(progress)
    .flatMap((place) => {
      const line = formatPlace(place)
      return line === undefined ? [] : [`${"  ".repeat(place.depth)}${line}`]
    })
    .join("\n")
