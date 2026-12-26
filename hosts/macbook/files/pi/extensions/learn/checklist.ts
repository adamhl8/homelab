import { homedir } from "node:os"

import type { Theme } from "@earendil-works/pi-coding-agent"
import type { Component, KeybindingsManager } from "@earendil-works/pi-tui"
import { Key, matchesKey, truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui"
import { clamp } from "es-toolkit"

import type { Suggestion, SuggestionGroup } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"

/** What Pi hands to a custom screen, with only the parts the checklist uses. */
interface ChecklistContext {
  tui: { terminal: { rows: number }; requestRender: () => void }
  theme: ChecklistTheme
  keybindings: KeybindingsManager
}

type ChecklistTheme = Pick<Theme, "fg" | "bold">

interface SuggestionRow {
  kind: "suggestion"
  suggestion: Suggestion
  /** The suggestion's place in its group, padded to line up with the others. */
  number: string
}

type ListRow = { kind: "gap" } | { kind: "heading"; group: SuggestionGroup } | SuggestionRow

const HINT = "up/down move   space pick   enter save picked   esc save none"
const SCROLL_HINT = "wheel or page up/down scroll"

/** How long typing has to stop before Space and Enter count. */
const TYPING_PAUSE_MS = 1000

const MIN_ROWS = 12
const WINDOW_SHARE = 0.7
/** The title, the divider, and the rows below them and the details. */
const FRAME_ROWS = 4
/** The empty column on each side. */
const MARGIN = 1

const WHITESPACE = /\s+/gv

const wrap = (text: string, width: number) => wrapTextWithAnsi(text.replaceAll("\t", "  "), width)

const shortenHome = (file: string) => {
  const home = homedir()
  return file.startsWith(`${home}/`) ? `~${file.slice(home.length)}` : file
}

/** Starts each line of the text with the marker, and indents the rows it wraps onto. */
const markLines = (text: string, marker: "- " | "+ ", width: number) =>
  text
    .split("\n")
    .flatMap((line) => wrap(line, width - marker.length).map((row, index) => `${index === 0 ? marker : "  "}${row}`))

const buildGroupRows = (group: SuggestionGroup): ListRow[] => {
  const { suggestions } = group
  const numberWidth = String(suggestions.length).length
  const suggestionRows = suggestions.map((suggestion, index): SuggestionRow => ({
    kind: "suggestion",
    suggestion,
    number: String(index + 1).padStart(numberWidth),
  }))
  return [{ kind: "heading", group }, ...suggestionRows]
}

const buildListRows = (groups: SuggestionGroup[]) =>
  groups.flatMap((group, index): ListRow[] => {
    const groupRows = buildGroupRows(group)
    return index === 0 ? groupRows : [{ kind: "gap" }, ...groupRows]
  })

const formatHeading = (theme: ChecklistTheme, group: SuggestionGroup) =>
  `${theme.fg("mdHeading", theme.bold(group.name))}   ${theme.fg("dim", shortenHome(group.file))}`

const formatDetails = (theme: ChecklistTheme, suggestion: Suggestion, width: number) => {
  const { reason, section, oldTexts, newText } = suggestion
  const removedRows = oldTexts.flatMap((text) => markLines(text, "- ", width))
  const addedRows = newText === undefined ? [] : markLines(newText, "+ ", width)
  return [
    ...wrap(reason, width),
    "",
    ...wrap(`Under "${section}"`, width).map((row) => theme.fg("accent", row)),
    ...removedRows.map((row) => theme.fg("toolDiffRemoved", row)),
    ...addedRows.map((row) => theme.fg("toolDiffAdded", row)),
  ]
}

const alignToEdges = (left: string, right: string, width: number) => {
  const gap = Math.max(1, width - visibleWidth(left) - visibleWidth(right))
  return `${left}${" ".repeat(gap)}${right}`
}

/** Builds the screen for picking suggestions. It calls `done` with the checked ones on Enter, and with none on Escape. */
export const createChecklist = (
  context: ChecklistContext,
  groups: SuggestionGroup[],
  done: (picks: Suggestion[]) => void,
): Component => {
  const { tui, theme, keybindings } = context
  const suggestions = groups.flatMap((group) => group.suggestions)
  const listRows = buildListRows(groups)
  const title = `Learn: ${suggestions.length} ${suggestions.length === 1 ? "suggestion" : "suggestions"}`
  const checkedSuggestions = new Set<Suggestion>()
  let highlightedIndex = 0
  let scrollTop = 0
  // The last render sets these, because they depend on the size of the window.
  let detailRowCount = 0
  let maxScrollTop = 0
  // The checklist can open while a message is being typed, and its spaces would check suggestions.
  let lastTypedAt = Date.now()

  const moveBy = (step: number) => {
    highlightedIndex = (highlightedIndex + step + suggestions.length) % suggestions.length
    scrollTop = 0
  }

  const scrollBy = (rowCount: number) => {
    scrollTop = clamp(scrollTop + rowCount, 0, maxScrollTop)
  }

  const toggle = () => {
    const highlighted = suggestions[highlightedIndex]
    if (highlighted && !checkedSuggestions.delete(highlighted)) checkedSuggestions.add(highlighted)
  }

  const formatSuggestion = ({ suggestion, number }: SuggestionRow) => {
    const checkbox = checkedSuggestions.has(suggestion) ? "[x]" : "[ ]"
    const row = `${checkbox} ${number}. ${suggestion.title.replaceAll(WHITESPACE, " ")}`
    const isHighlighted = suggestion === suggestions[highlightedIndex]
    return isHighlighted ? theme.fg("accent", theme.bold(`> ${row}`)) : `  ${row}`
  }

  const formatListRow = (row: ListRow) => {
    if (row.kind === "gap") return ""
    return row.kind === "heading" ? formatHeading(theme, row.group) : formatSuggestion(row)
  }

  /** Returns the part of the list around the highlighted suggestion, with its group's heading always in view. */
  const formatList = (rowCount: number) => {
    const highlighted = suggestions[highlightedIndex]
    const highlightedRow = listRows.findIndex((row) => row.kind === "suggestion" && row.suggestion === highlighted)
    const headingRow = listRows.findLastIndex((row, index) => row.kind === "heading" && index < highlightedRow)
    const top = clamp(highlightedRow - Math.floor(rowCount / 2), 0, listRows.length - rowCount)
    const visibleRows = listRows.slice(top, top + rowCount)
    const heading = listRows[headingRow]
    // A single row only has room for the suggestion itself.
    const isHeadingHidden = headingRow < top && rowCount > 1
    const shownRows = isHeadingHidden && heading ? [heading, ...visibleRows.slice(1)] : visibleRows
    return shownRows.map(formatListRow)
  }

  const render = (width: number) => {
    const contentWidth = Math.max(1, width - MARGIN * 2)
    const allDetails = suggestions.map((suggestion) => formatDetails(theme, suggestion, contentWidth))
    const details = allDetails[highlightedIndex] ?? []
    const hintRows = wrap(HINT, contentWidth).map((row) => theme.fg("dim", row))

    // Limit the height here, because Pi cuts off the bottom of a screen that's too tall.
    const { rows } = tui.terminal
    const rowBudget = Math.min(rows, Math.max(MIN_ROWS, Math.floor(rows * WINDOW_SHARE)))
    const contentRowCount = Math.max(2, rowBudget - FRAME_ROWS - hintRows.length)
    const listRowCount = Math.min(listRows.length, Math.floor(contentRowCount / 2))
    // Fit the tallest details, so the height doesn't change while moving.
    const tallestDetails = Math.max(...allDetails.map(({ length }) => length))
    detailRowCount = Math.min(tallestDetails, contentRowCount - listRowCount)
    maxScrollTop = Math.max(0, details.length - detailRowCount)
    scrollTop = clamp(scrollTop, 0, maxScrollTop)

    const detailRows = Array.from({ length: detailRowCount }, (_, index) => details[scrollTop + index] ?? "")
    const scrollHint = maxScrollTop > 0 ? theme.fg("dim", `${SCROLL_HINT} (${maxScrollTop - scrollTop} more)`) : ""

    return [
      alignToEdges(theme.fg("accent", theme.bold(title)), `${checkedSuggestions.size} picked`, contentWidth),
      "",
      ...formatList(listRowCount),
      theme.fg("border", "─".repeat(contentWidth)),
      ...detailRows,
      scrollHint,
      ...hintRows,
    ].map((row) => `${" ".repeat(MARGIN)}${truncateToWidth(row, contentWidth, "…")}`)
  }

  const handleInput = (data: string) => {
    if (keybindings.matches(data, "tui.select.cancel")) {
      done([])
      return
    }

    const isConfirm = keybindings.matches(data, "tui.select.confirm")
    const isSpace = matchesKey(data, Key.space)
    const isTyping = Date.now() - lastTypedAt < TYPING_PAUSE_MS
    if (isTyping && (isConfirm || isSpace)) return
    if (isConfirm) {
      done(suggestions.filter((suggestion) => checkedSuggestions.has(suggestion)))
      return
    }

    if (keybindings.matches(data, "tui.select.up")) moveBy(-1)
    else if (keybindings.matches(data, "tui.select.down")) moveBy(1)
    else if (keybindings.matches(data, "tui.select.pageUp")) scrollBy(-detailRowCount)
    else if (keybindings.matches(data, "tui.select.pageDown")) scrollBy(detailRowCount)
    else if (isSpace) toggle()
    else lastTypedAt = Date.now()
    tui.requestRender()
  }

  return {
    // Fullscreen mode otherwise uses Page Up and Page Down to scroll the conversation.
    capturesViewportInput: true,
    render,
    handleInput,
    handleMouse: ({ type, wheelDelta = 0 }) => {
      if (type !== "wheel") return
      scrollBy(wheelDelta)
      return { handled: true }
    },
    invalidate: () => {
      // Nothing is cached between renders.
    },
  }
}
