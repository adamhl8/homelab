import type { Theme } from "@earendil-works/pi-coding-agent"
import { truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui"
import { isErr } from "ts-explicit-errors"

import { formatError } from "#hosts/macbook/files/pi/extensions/shared/format-error.ts"
import { wrapItems } from "#hosts/macbook/files/pi/extensions/shared/wrap-items.ts"
import type { AttachedWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/attached-workflow.ts"
import type { DisplayEntry, DisplayRow, Mark } from "#hosts/macbook/files/pi/extensions/workflow/display-lines/rows.ts"
import { toDisplayRows } from "#hosts/macbook/files/pi/extensions/workflow/display-lines/rows.ts"

type DisplayTheme = Pick<Theme, "fg" | "bold">

const MARK_FORMATTERS: Record<Mark, (name: string, theme: DisplayTheme) => string> = {
  done: (name, theme) => `${theme.fg("success", "✓")} ${theme.fg("muted", name)}`,
  current: (name, theme) => `${theme.fg("accent", "●")} ${theme.fg("accent", theme.bold(name))}`,
  skipped: (name, theme) => `${theme.fg("warning", "–")} ${theme.fg("warning", name)}`,
  todo: (name, theme) => `${theme.fg("dim", "○")} ${theme.fg("dim", name)}`,
}

const GAP = "  "

const formatHeading = (row: DisplayRow, theme: DisplayTheme, labelWidth: number): string => {
  const { itemLabel, title } = row
  if (itemLabel === "") return theme.bold(title)
  return `${theme.fg("accent", itemLabel.padEnd(labelWidth))}${GAP}${title}`
}

/** Formats an entry as the parts that a line can wrap between. */
const formatEntry = (entry: DisplayEntry, theme: DisplayTheme): string[] => {
  if (entry.kind === "marked") return [MARK_FORMATTERS[entry.mark](entry.name, theme)]

  return entry.items.map(({ name, mark }, index) => {
    const opening = index === 0 ? theme.fg("muted", `▸ ${entry.name} (`) : ""
    const closing = index === entry.items.length - 1 ? theme.fg("muted", ")") : ""
    return `${opening}${MARK_FORMATTERS[mark](name, theme)}${closing}`
  })
}

const formatDisplayRows = (rows: DisplayRow[], theme: DisplayTheme, width: number): string[] => {
  const labelWidth = Math.max(...rows.map(({ itemLabel }) => itemLabel.length))
  const formattedRows = rows.map((row) => ({
    heading: formatHeading(row, theme, labelWidth),
    parts: row.entries.flatMap((entry) => formatEntry(entry, theme)),
  }))
  const longestHeading = Math.max(...formattedRows.map(({ heading }) => visibleWidth(heading)))
  const headingWidth = Math.min(longestHeading, Math.floor(width / 3))
  const partsWidth = width - headingWidth - GAP.length

  return formattedRows.flatMap(({ heading, parts }) =>
    wrapItems(parts, GAP, partsWidth).map((line, index) => {
      const shownHeading = truncateToWidth(index === 0 ? heading : "", headingWidth, "…", true)
      return `${shownHeading}${GAP}${line}`
    }),
  )
}

const BAR = "▌"
const BAR_GAP = " "

export const formatDisplay = (workflow: AttachedWorkflow, theme: DisplayTheme, width: number): string[] => {
  if (!workflow) return []
  const contentWidth = width - BAR.length - BAR_GAP.length
  const lines = isErr(workflow)
    ? wrapTextWithAnsi(theme.fg("error", formatError(workflow)), contentWidth)
    : formatDisplayRows(toDisplayRows(workflow), theme, contentWidth)
  return lines.map((line) => `${theme.fg("accent", BAR)}${BAR_GAP}${line}`)
}
