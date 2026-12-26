import { afterAll, describe, expect, it, setSystemTime } from "bun:test"
import { homedir } from "node:os"
import path from "node:path"

import type { TuiMouseEvent } from "@earendil-works/pi-tui"
import { KeybindingsManager, stripTerminalSequences, TUI_KEYBINDINGS, visibleWidth } from "@earendil-works/pi-tui"

import { createChecklist } from "#hosts/macbook/files/pi/extensions/learn/checklist.ts"
import type { Suggestion, SuggestionGroup } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"

const UP = "\u001B[A"
const DOWN = "\u001B[B"
const PAGE_UP = "\u001B[5~"
const PAGE_DOWN = "\u001B[6~"
const SPACE = " "
const ENTER = "\r"
const ESCAPE = "\u001B"

const SINGLE_TITLE = /Learn: 1 suggestion\s/v
const TAB_OR_LINE_BREAK = /[\t\n]/v
const WHITESPACE = /\s+/gv

const REMOVED = "\u001B[31m"
const ADDED = "\u001B[32m"
const COLOR_CODES = new Map([
  ["toolDiffRemoved", REMOVED],
  ["toolDiffAdded", ADDED],
])

/** Stands in for Pi's theme, which only a running Pi has. */
const THEME = {
  fg: (color: string, text: string) => `${COLOR_CODES.get(color) ?? "\u001B[36m"}${text}\u001B[39m`,
  bold: (text: string) => `\u001B[1m${text}\u001B[22m`,
}

const buildSuggestion = (title: string, changes: Partial<Suggestion> = {}): Suggestion => ({
  title,
  reason: `Reason for ${title}.`,
  file: "/project/AGENTS.md",
  section: "Comments",
  oldTexts: [],
  newText: `Text for ${title}.`,
  ...changes,
})

const buildLines = (count: number) => Array.from({ length: count }, (_, index) => `Line ${index + 1}.`).join("\n")

const FIRST = buildSuggestion("First")
const SECOND = buildSuggestion("Second")
const THIRD = buildSuggestion("Third")
const LONG = buildSuggestion("Long", { newText: buildLines(60) })

const buildGroup = (name: string, file: string, titles: string[]): SuggestionGroup => ({
  name,
  file,
  suggestions: titles.map((title) => buildSuggestion(title, { file })),
})

const GLOBAL = buildGroup("Global AGENTS.md", path.join(homedir(), ".pi/agent/AGENTS.md"), ["One", "Two"])
const PROJECT = buildGroup("Project AGENTS.md", "/project/AGENTS.md", ["Three"])
const SKILL = buildGroup("typescript skill", "/skills/typescript/SKILL.md", ["Four", "Five"])

/** Moves the clock, which is safe beside other tests because none of these wait for anything. */
const passTime = (milliseconds: number) => {
  setSystemTime(Date.now() + milliseconds)
}

afterAll(() => {
  setSystemTime()
})

interface ChecklistOptions {
  width?: number
  rows?: number
  /** Leaves out the wait before the first key. */
  isJustOpened?: boolean
}

const openGroups = (groups: SuggestionGroup[], options: ChecklistOptions = {}) => {
  let { width = 80 } = options
  const terminal = { rows: options.rows ?? 40 }
  let picks: Suggestion[] | undefined
  const tui = {
    terminal,
    requestRender: () => {
      /* empty */
    },
  }
  const keybindings = new KeybindingsManager(TUI_KEYBINDINGS)
  const checklist = createChecklist({ tui, theme: THEME, keybindings }, groups, (value) => {
    picks = value
  })

  const getColoredRows = () => [...checklist.render(width)]
  const getRows = () => getColoredRows().map((row) => stripTerminalSequences(row))
  // Render after each key, the way Pi does between key presses.
  const press = (...keys: string[]) => {
    for (const key of keys) {
      checklist.handleInput?.(key)
      getColoredRows()
    }
  }
  const typeText = (text: string) => {
    for (const character of text) press(character)
  }
  const wheel = (wheelDelta: number) => {
    const event: TuiMouseEvent = {
      type: "wheel",
      button: "none",
      x: 0,
      y: 0,
      screenX: 0,
      screenY: 0,
      width,
      height: getColoredRows().length,
      shift: false,
      alt: false,
      ctrl: false,
      wheelDelta,
    }
    const result = checklist.handleMouse?.(event)
    getColoredRows()
    return result
  }
  const resize = (newWidth: number, newRows: number) => {
    width = newWidth
    terminal.rows = newRows
  }
  const getHighlightedRow = () => getRows().find((row) => row.trimStart().startsWith("> "))
  getColoredRows()
  if (!options.isJustOpened) passTime(1000)
  return {
    checklist,
    press,
    typeText,
    wheel,
    resize,
    getRows,
    getColoredRows,
    getHighlightedRow,
    getPicks: () => picks,
  }
}

/** Opens the checklist with every suggestion in one group. */
const openChecklist = (suggestions: Suggestion[], options?: ChecklistOptions) =>
  openGroups([{ name: "Project AGENTS.md", file: "/project/AGENTS.md", suggestions }], options)

describe("picking", () => {
  it("should start with nothing checked", () => {
    const { getRows, getPicks } = openChecklist([FIRST, SECOND, THIRD])
    const [title = ""] = getRows()

    expect(title).toContain("Learn: 3 suggestions")
    expect(title).toContain("0 picked")
    expect(getRows().join("\n")).not.toContain("[x]")
    expect(getPicks()).toBeUndefined()
  })

  it("should return the checked suggestions in list order", () => {
    const { press, getRows, getPicks } = openChecklist([FIRST, SECOND, THIRD])
    press(DOWN, DOWN, SPACE, UP, UP, SPACE)

    expect(getRows()[0]).toContain("2 picked")

    press(ENTER)

    expect(getPicks()).toStrictEqual([FIRST, THIRD])
  })

  it("should return nothing on Enter when nothing is checked", () => {
    const { press, getPicks } = openChecklist([FIRST, SECOND])
    press(ENTER)

    expect(getPicks()).toStrictEqual([])
  })

  it("should return nothing on Escape even when some are checked", () => {
    const { press, getPicks } = openChecklist([FIRST, SECOND])
    press(SPACE, ESCAPE)

    expect(getPicks()).toStrictEqual([])
  })

  it("should uncheck a checked suggestion", () => {
    const { press, getPicks } = openChecklist([FIRST, SECOND])
    press(SPACE, SPACE, ENTER)

    expect(getPicks()).toStrictEqual([])
  })

  it("should wrap around at both ends", () => {
    const { press, getHighlightedRow } = openChecklist([FIRST, SECOND, THIRD])
    press(UP)

    expect(getHighlightedRow()).toContain("3. Third")

    press(DOWN)

    expect(getHighlightedRow()).toContain("1. First")
  })

  it("should handle a single suggestion", () => {
    const { press, getRows, getPicks } = openChecklist([FIRST])

    expect(getRows()[0]).toMatch(SINGLE_TITLE)

    press(SPACE, ENTER)

    expect(getPicks()).toStrictEqual([FIRST])
  })
})

describe("groups", () => {
  it("should list each group under its name and file, numbered from 1", () => {
    const { getRows } = openGroups([GLOBAL, PROJECT, SKILL])
    const rows = getRows().map((row) => row.trimEnd())

    expect(rows.slice(2, 12)).toStrictEqual([
      " Global AGENTS.md   ~/.pi/agent/AGENTS.md",
      " > [ ] 1. One",
      "   [ ] 2. Two",
      "",
      " Project AGENTS.md   /project/AGENTS.md",
      "   [ ] 1. Three",
      "",
      " typescript skill   /skills/typescript/SKILL.md",
      "   [ ] 1. Four",
      "   [ ] 2. Five",
    ])
    expect(rows[0]).toContain("Learn: 5 suggestions")
  })

  it("should move from one group to the next, and wrap around", () => {
    const { press, getHighlightedRow } = openGroups([GLOBAL, PROJECT, SKILL])
    press(DOWN, DOWN)

    expect(getHighlightedRow()).toContain("1. Three")

    press(DOWN)

    expect(getHighlightedRow()).toContain("1. Four")

    press(UP, UP, UP, UP)

    expect(getHighlightedRow()).toContain("2. Five")
  })

  it("should check and return only the picked ones when numbers repeat", () => {
    const { press, getRows, getPicks } = openGroups([GLOBAL, PROJECT, SKILL])
    press(DOWN, DOWN, SPACE)

    expect(getRows().filter((row) => row.includes("[x]"))).toHaveLength(1)

    press(DOWN, DOWN, SPACE, ENTER)

    expect(getPicks()?.map(({ title }) => title)).toStrictEqual(["Three", "Five"])
  })

  it("should keep the highlighted suggestion's group name in view", () => {
    const titles = Array.from({ length: 20 }, (_, index) => `Item ${index + 1}`)
    const groups = [
      buildGroup("Global AGENTS.md", "/global/AGENTS.md", titles),
      buildGroup("Project AGENTS.md", "/project/AGENTS.md", titles),
    ]
    for (const rows of [12, 24, 60]) {
      const { press, getRows, getHighlightedRow } = openGroups(groups, { rows })
      for (const { name } of groups) {
        for (const title of titles) {
          const headings = getRows().filter((row) => row.includes("AGENTS.md   /"))

          expect(getHighlightedRow()).toEndWith(title)
          expect(headings.some((row) => row.includes(name))).toBe(true)

          press(DOWN)
        }
      }
    }
  })
})

describe("opening while the developer is typing", () => {
  it("should not pick or close from the rest of a sentence", () => {
    const { press, typeText, getRows, getPicks } = openChecklist([FIRST, SECOND], { isJustOpened: true })
    typeText("fix this")
    press(ENTER)

    expect(getRows()[0]).toContain("0 picked")
    expect(getPicks()).toBeUndefined()
  })

  it("should not pick or close from a sentence that goes on after a pause", () => {
    const { press, typeText, getRows, getPicks } = openChecklist([FIRST, SECOND], { isJustOpened: true })
    typeText("fix")
    passTime(5000)
    typeText("it now")
    press(ENTER)

    expect(getRows()[0]).toContain("0 picked")
    expect(getPicks()).toBeUndefined()
  })

  it("should work normally once the typing stops", () => {
    const { press, typeText, getPicks } = openChecklist([FIRST, SECOND], { isJustOpened: true })
    typeText("fix this")
    press(ENTER)
    passTime(1000)
    press(SPACE, ENTER)

    expect(getPicks()).toStrictEqual([FIRST])
  })

  it("should close on Escape right away", () => {
    const { press, getPicks } = openChecklist([FIRST], { isJustOpened: true })
    press(ESCAPE)

    expect(getPicks()).toStrictEqual([])
  })
})

describe("details", () => {
  it("should show the highlighted suggestion's reason and section", () => {
    const { press, getRows } = openChecklist([FIRST, buildSuggestion("Second", { section: "Style" })])

    expect(getRows().join("\n")).toContain("Reason for First.")
    expect(getRows().join("\n")).toContain('Under "Comments"')

    press(DOWN)

    expect(getRows().join("\n")).not.toContain("Reason for First.")
    expect(getRows().join("\n")).toContain("Reason for Second.")
    expect(getRows().join("\n")).toContain('Under "Style"')
  })

  it("should color old text as removed and new text as added", () => {
    const merge = buildSuggestion("Merge", { oldTexts: ["One", "Two"], newText: "Both" })
    const removal: Suggestion = {
      title: "Removal",
      reason: "Unused.",
      file: "/a.md",
      section: "B",
      oldTexts: ["Gone"],
    }
    const { press, getColoredRows } = openChecklist([merge, FIRST, removal])
    const getChanges = () =>
      getColoredRows()
        .filter((row) => row.includes(REMOVED) || row.includes(ADDED))
        .map((row) => ({ isAdded: row.includes(ADDED), text: stripTerminalSequences(row).trim() }))

    expect(getChanges()).toStrictEqual([
      { isAdded: false, text: "- One" },
      { isAdded: false, text: "- Two" },
      { isAdded: true, text: "+ Both" },
    ])

    press(DOWN)

    expect(getChanges()).toStrictEqual([{ isAdded: true, text: "+ Text for First." }])

    press(DOWN)

    expect(getChanges()).toStrictEqual([{ isAdded: false, text: "- Gone" }])
  })

  it("should mark every line of a text and indent the rows it wraps onto", () => {
    const suggestion = buildSuggestion("Lines", { newText: "aaaa bbbb cccc dddd eeee ffff\nSecond line" })
    const { getRows } = openChecklist([suggestion], { width: 24 })
    const rows = getRows().map((row) => row.trimEnd())

    expect(rows).toContain(" + aaaa bbbb cccc dddd")
    expect(rows).toContain("   eeee ffff")
    expect(rows).toContain(" + Second line")
  })
})

describe("scrolling", () => {
  it("should scroll long details and stop at both ends", () => {
    const { press, getRows } = openChecklist([LONG], { rows: 24 })
    const firstRows = getRows()

    expect(firstRows.join("\n")).toContain("wheel or page up/down scroll")
    expect(firstRows.join("\n")).toContain("+ Line 1.")

    press(PAGE_DOWN)

    expect(getRows().join("\n")).not.toContain("+ Line 1.")

    press(...Array.from<string>({ length: 50 }).fill(PAGE_DOWN))

    expect(getRows().join("\n")).toContain("+ Line 60.")

    press(...Array.from<string>({ length: 50 }).fill(PAGE_UP))

    expect(getRows()).toStrictEqual(firstRows)
  })

  it("should scroll the details with the mouse wheel", () => {
    const { wheel, getRows, getHighlightedRow } = openChecklist([LONG, SECOND], { rows: 24 })
    const firstRows = getRows()
    const firstDetails = firstRows.findIndex((row) => row.includes("Reason for Long."))
    const fourthDetailRow = firstRows[firstDetails + 3]

    expect(wheel(3)).toStrictEqual({ handled: true })
    expect(getRows()[firstDetails]).toBe(fourthDetailRow)
    expect(getHighlightedRow()).toContain("1. Long")

    wheel(-100)

    expect(getRows()).toStrictEqual(firstRows)
  })

  it("should take the wheel even when there is nothing to scroll", () => {
    const { wheel, getRows } = openChecklist([FIRST])
    const rows = getRows()

    expect(rows.join("\n")).not.toContain("scroll")
    expect(wheel(3)).toStrictEqual({ handled: true })
    expect(getRows()).toStrictEqual(rows)
  })

  it("should get Page Up and Page Down in fullscreen mode", () => {
    expect(openChecklist([LONG]).checklist.capturesViewportInput).toBe(true)
  })

  it("should start at the top of the next suggestion after scrolling", () => {
    const { press, getRows } = openChecklist([LONG, { ...LONG, title: "Other", reason: "Other reason." }], { rows: 24 })
    press(PAGE_DOWN, DOWN)

    expect(getRows().join("\n")).toContain("Other reason.")
  })
})

describe("fitting the window", () => {
  it("should keep the highlighted suggestion in view", () => {
    const suggestions = Array.from({ length: 30 }, (_, index) => buildSuggestion(`Item ${index + 1}`))
    const { press, getHighlightedRow } = openChecklist(suggestions, { rows: 24 })
    press(...Array.from<string>({ length: 20 }).fill(DOWN))

    expect(getHighlightedRow()).toContain("21. Item 21")
  })

  it("should fit the window at any size", () => {
    const awkward = buildSuggestion("A title\nwith a line break and 日本語 that goes on for quite a while ".repeat(3), {
      reason: "\tTabs\tand 日本語の文字 ".repeat(20),
      section: "A long heading ".repeat(20),
      oldTexts: ["\t- Nested\n\t\t- Deeper"],
      newText: "日本語".repeat(100),
    })
    for (const width of [30, 80, 200]) {
      for (const [rows, budget] of [
        [12, 12],
        [24, 16],
        [60, 42],
      ] as const) {
        const groups = [
          { name: "Project AGENTS.md", file: `/${"long".repeat(50)}`, suggestions: [awkward, LONG] },
          { name: "typescript skill", file: "/skills/typescript/SKILL.md", suggestions: [FIRST] },
        ]
        const { getColoredRows } = openGroups(groups, { width, rows })
        const renderedRows = getColoredRows()
        // The hint wraps in a narrow window.
        const text = stripTerminalSequences(renderedRows.join(" ")).replaceAll(WHITESPACE, " ")

        expect(Math.max(...renderedRows.map((row) => visibleWidth(row)))).toBeLessThanOrEqual(width)
        expect(renderedRows.length).toBeLessThanOrEqual(budget)
        expect(renderedRows.join("")).not.toMatch(TAB_OR_LINE_BREAK)
        expect(text.trim()).toEndWith("esc save none")
      }
    }
  })

  it("should fit the new size after a resize, and keep the highlight and checks", () => {
    const { press, resize, getRows, getHighlightedRow } = openChecklist([FIRST, SECOND, LONG])
    press(DOWN, SPACE)
    resize(40, 16)

    expect(getHighlightedRow()).toContain("[x] 2. Second")
    expect(getRows()).toHaveLength(12)
    expect(Math.max(...getRows().map((row) => visibleWidth(row)))).toBeLessThanOrEqual(40)
  })

  it("should keep its height while moving", () => {
    const { press, getRows } = openChecklist([FIRST, LONG], { rows: 24 })
    const firstHeight = getRows().length
    press(DOWN)

    expect(getRows()).toHaveLength(firstHeight)
  })
})
