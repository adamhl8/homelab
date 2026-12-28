import type { ActiveRun } from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import { isNamed } from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import type { Item, ListedStage, ListEntry } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import type { Place } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"
import { listPlaces, listStagePlaces } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

/** One list of stages: the whole run, or an item the current stage is in. */
export interface DisplayRow {
  /** The item's label, or an empty string for the whole run. */
  itemLabel: string
  title: string
  entries: DisplayEntry[]
}

export type DisplayEntry = MarkedEntry | LoopEntry

/** A stage, an item, or a loop that has no items yet. */
interface MarkedEntry {
  name: string
  kind: "marked"
  mark: Mark
}

interface LoopEntry {
  name: string
  kind: "loop"
  items: MarkedEntry[]
}

export type Mark = "done" | "current" | "skipped" | "todo"

const listEarlierEntries = (places: Place[], currentStage: ListedStage): Set<ListEntry> => {
  const currentIndex = places.findIndex((place) => place.kind === "stage" && place.stage === currentStage)
  const earlierEntries = places.slice(0, currentIndex).flatMap((place): ListEntry[] => {
    if (place.kind === "item") return []
    return [place.kind === "stage" ? place.stage : place.loop]
  })
  return new Set(earlierEntries)
}

const toStageMark = (stage: ListedStage, earlierEntries: Set<ListEntry>): Mark => {
  if (stage.current) return "current"
  if (stage.done) return "done"
  return earlierEntries.has(stage) ? "skipped" : "todo"
}

const listStagesIn = (item: Item) => listStagePlaces(item).map(({ stage }) => stage)

const toItemMark = (item: Item, earlierEntries: Set<ListEntry>): Mark => {
  const stageMarks = new Set(listStagesIn(item).map((stage) => toStageMark(stage, earlierEntries)))
  if (stageMarks.has("current")) return "current"
  if (stageMarks.has("skipped")) return "skipped"
  return stageMarks.has("done") && stageMarks.size === 1 ? "done" : "todo"
}

const toMarkedEntry = (name: string, mark: Mark): MarkedEntry => ({ name, kind: "marked", mark })

/** Converts the places of one list. All its items go into the same loop, because a list has one loop at most. */
const toDisplayEntries = (places: Place[], earlierEntries: Set<ListEntry>): DisplayEntry[] => {
  const items = places
    .filter((place) => place.kind === "item")
    .map(({ label, item }) => toMarkedEntry(label, toItemMark(item, earlierEntries)))

  return places.flatMap((place): DisplayEntry[] => {
    if (place.kind === "item") return []
    if (place.kind === "stage") return [toMarkedEntry(place.stage.name, toStageMark(place.stage, earlierEntries))]

    const { loop } = place
    if (loop.items.length > 0) return [{ name: loop.forEach, kind: "loop", items }]
    const emptyLoopMark = earlierEntries.has(loop) ? "skipped" : "todo"
    return [toMarkedEntry(loop.forEach, emptyLoopMark)]
  })
}

const WHITESPACE = /\s+/gv

export const toDisplayRows = (run: ActiveRun): DisplayRow[] => {
  const { workflow, progress, currentStage } = run
  const places = listPlaces(progress)
  const earlierEntries = listEarlierEntries(places, currentStage.stage)
  const toDisplayRow = (itemLabel: string, title: string): DisplayRow => {
    const placesInList = places.filter((place) => place.itemLabel === itemLabel)
    return { itemLabel, title, entries: toDisplayEntries(placesInList, earlierEntries) }
  }

  const itemRows = places
    .filter((place) => place.kind === "item")
    .filter(({ item }) => listStagesIn(item).includes(currentStage.stage))
    // Replace line breaks in the title, because Pi draws the next line over the text after one.
    .map(({ label, item }) => toDisplayRow(label, item.title.replaceAll(WHITESPACE, " ")))
  const runTitle = isNamed(run) ? run.name : `${workflow} (no name yet)`
  return [toDisplayRow("", runTitle), ...itemRows]
}
