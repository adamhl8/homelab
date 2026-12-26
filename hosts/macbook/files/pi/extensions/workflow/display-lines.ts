import type { Theme } from "@earendil-works/pi-coding-agent"
import { truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui"
import { isErr } from "ts-explicit-errors"

import { formatError } from "#hosts/macbook/files/pi/extensions/shared/format-error.ts"
import { wrapItems } from "#hosts/macbook/files/pi/extensions/shared/wrap-items.ts"
import type { AttachedWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/attached-workflow.ts"
import type { Item, ListedStage } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import type { UnfinishedWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/saved-workflows.ts"
import type { Place } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"
import { listPlaces, listStagePlaces } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

/** One list of stages: the whole workflow, or an item the current stage is in. */
interface DisplayRow {
  heading: string
  entries: DisplayEntry[]
}

interface DisplayEntry {
  name: string
  mark: Mark | "empty-loop"
}

type Mark = "done" | "current" | "skipped" | "todo"

type StageMarks = Map<ListedStage, Mark>

const markStages = (stages: ListedStage[]): StageMarks => {
  const currentIndex = stages.findIndex((stage) => stage.current)
  const toMark = (stage: ListedStage, index: number): Mark => {
    if (stage.current) return "current"
    if (stage.done) return "done"
    return index < currentIndex ? "skipped" : "todo"
  }
  return new Map(stages.map((stage, index) => [stage, toMark(stage, index)]))
}

const listStagesIn = (item: Item) => listStagePlaces(item).map(({ stage }) => stage)

const toItemMark = (item: Item, stageMarks: StageMarks): Mark => {
  const marks = new Set(listStagesIn(item).map((stage) => stageMarks.get(stage)))
  if (marks.has("current")) return "current"
  if (marks.has("skipped")) return "skipped"
  return marks.has("done") && marks.size === 1 ? "done" : "todo"
}

const toDisplayEntries = (place: Place, stageMarks: StageMarks): DisplayEntry[] => {
  if (place.kind === "stage") return [{ name: place.stage.name, mark: stageMarks.get(place.stage) ?? "todo" }]
  if (place.kind === "item") return [{ name: place.label, mark: toItemMark(place.item, stageMarks) }]
  return place.loop.items.length === 0 ? [{ name: place.loop.forEach, mark: "empty-loop" }] : []
}

const WHITESPACE = /\s+/gv

const toDisplayRows = (workflow: UnfinishedWorkflow): DisplayRow[] => {
  const { name, progress, currentStage } = workflow
  const places = listPlaces(progress)
  const stageMarks = markStages(listStagePlaces(progress).map(({ stage }) => stage))
  const listEntriesIn = (itemLabel: string) =>
    places.filter((place) => place.itemLabel === itemLabel).flatMap((place) => toDisplayEntries(place, stageMarks))

  const itemRows = places
    .filter((place) => place.kind === "item")
    .filter(({ item }) => listStagesIn(item).includes(currentStage.stage))
    .map(({ label, item }) => ({
      // Replace line breaks in the title, because Pi draws the next line over the text after one.
      heading: `${label} ${item.title.replaceAll(WHITESPACE, " ")}`,
      entries: listEntriesIn(label),
    }))
  return [{ heading: name, entries: listEntriesIn("") }, ...itemRows]
}

type DisplayTheme = Pick<Theme, "fg" | "bold">

const ENTRY_FORMATTERS: Record<DisplayEntry["mark"], (name: string, theme: DisplayTheme) => string> = {
  done: (name, theme) => `${theme.fg("success", "✓")} ${theme.fg("muted", name)}`,
  current: (name, theme) => `${theme.fg("accent", "●")} ${theme.fg("accent", theme.bold(name))}`,
  skipped: (name, theme) => `${theme.fg("warning", "–")} ${theme.fg("warning", name)}`,
  todo: (name, theme) => `${theme.fg("dim", "○")} ${theme.fg("dim", name)}`,
  "empty-loop": (name, theme) => theme.fg("dim", `no ${name} yet`),
}

const MARGIN = " "
const GAP = "  "

const formatDisplayRows = (rows: DisplayRow[], theme: DisplayTheme, width: number): string[] => {
  const longestHeading = Math.max(...rows.map(({ heading }) => visibleWidth(heading)))
  const headingWidth = Math.min(longestHeading, Math.floor(width / 3))
  const entriesWidth = width - headingWidth - MARGIN.length - GAP.length

  return rows.flatMap(({ heading, entries }) => {
    const items = entries.map(({ name, mark }) => ENTRY_FORMATTERS[mark](name, theme))
    return wrapItems(items, GAP, entriesWidth).map((line, index) => {
      const shownHeading = truncateToWidth(index === 0 ? heading : "", headingWidth, "…", true)
      return `${MARGIN}${shownHeading}${GAP}${line}`
    })
  })
}

const formatDisplayError = (error: Error, theme: DisplayTheme, width: number): string[] => {
  const message = theme.fg("error", formatError(error))
  return wrapTextWithAnsi(message, width - MARGIN.length).map((line) => `${MARGIN}${line}`)
}

export const formatDisplay = (workflow: AttachedWorkflow, theme: DisplayTheme, width: number): string[] => {
  if (!workflow) return []
  if (isErr(workflow)) return formatDisplayError(workflow, theme, width)
  return formatDisplayRows(toDisplayRows(workflow), theme, width)
}
