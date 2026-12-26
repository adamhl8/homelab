import { homedir } from "node:os"

import type { Theme } from "@earendil-works/pi-coding-agent"
import type { Component, KeybindingsManager } from "@earendil-works/pi-tui"
import { Key, matchesKey, truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui"
import { clamp } from "es-toolkit"

import type { Suggestion } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"

/** What Pi hands to a custom screen, with only the parts the checklist uses. */
interface ChecklistContext {
  tui: { terminal: { rows: number }; requestRender: () => void }
  theme: ChecklistTheme
  keybindings: KeybindingsManager
}

type ChecklistTheme = Pick<Theme, "fg" | "bold">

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

const formatDetails = (theme: ChecklistTheme, suggestion: Suggestion, width: number) => {
  const { reason, file, section, oldTexts, newText } = suggestion
  const removedRows = oldTexts.flatMap((text) => markLines(text, "- ", width))
  const addedRows = newText === undefined ? [] : markLines(newText, "+ ", width)
  return [
    ...wrap(reason, width),
    "",
    ...wrap(`${shortenHome(file)} > ${section}`, width).map((row) => theme.fg("accent", row)),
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
  suggestions: Suggestion[],
  done: (picks: Suggestion[]) => void,
): Component => {
  const { tui, theme, keybindings } = context
  const title = `Learn: ${suggestions.length} ${suggestions.length === 1 ? "suggestion" : "suggestions"}`
  const checkedIndexes = new Set<number>()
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
    if (!checkedIndexes.delete(highlightedIndex)) checkedIndexes.add(highlightedIndex)
  }

  const formatListRow = (suggestion: Suggestion, index: number) => {
    const checkbox = checkedIndexes.has(index) ? "[x]" : "[ ]"
    const number = String(index + 1).padStart(String(suggestions.length).length)
    const row = `${checkbox} ${number}. ${suggestion.title.replaceAll(WHITESPACE, " ")}`
    return index === highlightedIndex ? theme.fg("accent", theme.bold(`> ${row}`)) : `  ${row}`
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
    const listRowCount = Math.min(suggestions.length, Math.floor(contentRowCount / 2))
    // Fit the tallest details, so the height doesn't change while moving.
    const tallestDetails = Math.max(...allDetails.map(({ length }) => length))
    detailRowCount = Math.min(tallestDetails, contentRowCount - listRowCount)
    maxScrollTop = Math.max(0, details.length - detailRowCount)
    scrollTop = clamp(scrollTop, 0, maxScrollTop)

    const maxListTop = suggestions.length - listRowCount
    const listTop = clamp(highlightedIndex - Math.floor(listRowCount / 2), 0, maxListTop)
    const listRows = suggestions.map(formatListRow).slice(listTop, listTop + listRowCount)
    const detailRows = Array.from({ length: detailRowCount }, (_, index) => details[scrollTop + index] ?? "")
    const scrollHint = maxScrollTop > 0 ? theme.fg("dim", `${SCROLL_HINT} (${maxScrollTop - scrollTop} more)`) : ""

    return [
      alignToEdges(theme.fg("accent", theme.bold(title)), `${checkedIndexes.size} picked`, contentWidth),
      "",
      ...listRows,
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
      done(suggestions.filter((_, index) => checkedIndexes.has(index)))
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
