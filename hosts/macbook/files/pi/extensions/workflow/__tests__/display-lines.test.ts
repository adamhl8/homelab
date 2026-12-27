import { describe, expect, it } from "bun:test"
import { stripVTControlCharacters } from "node:util"

import { visibleWidth } from "@earendil-works/pi-tui"
import { err } from "ts-explicit-errors"

import { formatDisplay } from "#hosts/macbook/files/pi/extensions/workflow/display-lines.ts"
import type { ListEntry } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import { findCurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

const WIDE = 200
const PLAIN = { fg: (_color: string, text: string) => text, bold: (text: string) => text }
const TAGGED = { fg: (color: string, text: string) => `<${color}>${text}</>`, bold: (text: string) => `*${text}*` }

const todo = (name: string) => ({ name, done: false, current: false })
const done = (name: string) => ({ name, done: true, current: false })
const current = (name: string) => ({ name, done: false, current: true })

const toWorkflow = (stages: ListEntry[]) => {
  const progress = { stages }
  const currentStage = findCurrentStage(progress)
  if (!currentStage) throw new Error("the workflow is finished")
  return { name: "one", dir: "/project/.workflow/one", progress, currentStage }
}

const show = (stages: ListEntry[], width = WIDE) => {
  const lines = formatDisplay(toWorkflow(stages), PLAIN, width)
  return `\n${lines.map((line) => stripVTControlCharacters(line).trimEnd()).join("\n")}\n`
}

const buildPiece = (title: string, stages: ListEntry[]) => ({ title, stages })

describe("formatDisplay", () => {
  it("should show nothing without a workflow", () => {
    expect(formatDisplay(undefined, PLAIN, WIDE)).toStrictEqual([])
  })

  it("should have one line for a stage that isn't in an item", () => {
    const stages = [done("Discuss"), current("Plan"), { forEach: "piece", items: [] }, todo("Final review")]

    expect(show(stages)).toBe(`
▌ one  ✓ Discuss  ● Plan  ○ piece  ○ Final review
`)
  })

  it("should have a line for each item the stage is in", () => {
    const subPieces = [
      { title: "Returning it", stages: [done("Rundown"), done("Build")] },
      { title: "Printing it", stages: [done("Rundown"), current("Build")] },
      { title: "Coloring it", stages: [todo("Rundown"), todo("Build")] },
    ]
    const pieces = [
      buildPiece("Read the output", [{ forEach: "sub-piece", items: [] }, done("Commit")]),
      buildPiece("Show the output", [{ forEach: "sub-piece", items: subPieces }, todo("Commit")]),
      buildPiece("Show the errors", [{ forEach: "sub-piece", items: [] }, todo("Commit")]),
    ]

    expect(show([done("Plan"), { forEach: "piece", items: pieces }, todo("Final review")])).toBe(`
▌ one                  ✓ Plan  ▸ piece (✓ 1  ● 2  ○ 3)  ○ Final review
▌ 2   Show the output  ▸ sub-piece (✓ 2a  ● 2b  ○ 2c)  ○ Commit
▌ 2b  Printing it      ✓ Rundown  ● Build
`)
  })

  it("should keep a loop's parentheses when all its items are done", () => {
    const pieces = [buildPiece("Read the output", [done("Build")]), buildPiece("Show the output", [done("Build")])]

    expect(show([{ forEach: "piece", items: pieces }, current("Final review")])).toBe(`
▌ one  ▸ piece (✓ 1  ✓ 2)  ● Final review
`)
  })

  it("should mark a loop that was passed without getting any items", () => {
    const pieces = [buildPiece("Show the output", [{ forEach: "sub-piece", items: [] }, current("Commit")])]

    expect(show([{ forEach: "piece", items: pieces }])).toBe(`
▌ one                 ▸ piece (● 1)
▌ 1  Show the output  – sub-piece  ● Commit
`)
  })

  it("should keep an item marked as done when it has a loop without items", () => {
    const pieces = [buildPiece("Read the output", [{ forEach: "sub-piece", items: [] }, done("Commit")])]

    expect(show([current("Plan"), { forEach: "piece", items: pieces }])).toBe(`
▌ one  ● Plan  ▸ piece (✓ 1)
`)
  })

  it("should not mark a loop without items as passed after going back to a stage before it", () => {
    expect(show([current("Plan"), { forEach: "piece", items: [] }, done("Final review"), todo("Learn")])).toBe(`
▌ one  ● Plan  ○ piece  ✓ Final review  ○ Learn
`)
  })

  it("should mark the stages that were passed without being done, and the items they're in", () => {
    const pieces = [
      buildPiece("Read the output", [done("Build"), todo("Comments"), done("Commit")]),
      buildPiece("Show the output", [todo("Build"), current("Commit")]),
    ]

    expect(show([todo("Plan"), { forEach: "piece", items: pieces }, todo("Final review")])).toBe(`
▌ one                 – Plan  ▸ piece (– 1  ● 2)  ○ Final review
▌ 2  Show the output  – Build  ● Commit
`)
  })

  it("should keep what's done after going back, and mark the current stage even when it was done before", () => {
    const pieces = [
      buildPiece("Read the output", [{ name: "Build", done: true, current: true }, done("Commit")]),
      buildPiece("Show the output", [done("Build"), todo("Commit")]),
    ]

    expect(show([{ forEach: "piece", items: pieces }])).toBe(`
▌ one                 ▸ piece (● 1  ○ 2)
▌ 1  Read the output  ● Build  ✓ Commit
`)
  })

  it("should not mark a piece as missed when it was added after a later stage was done", () => {
    const pieces = [
      buildPiece("Read the output", [current("Build"), todo("Commit")]),
      buildPiece("Late", [todo("Build")]),
    ]

    expect(show([{ forEach: "piece", items: pieces }, done("Final review"), todo("Learn")])).toBe(`
▌ one                 ▸ piece (● 1  ○ 2)  ✓ Final review  ○ Learn
▌ 1  Read the output  ● Build  ○ Commit
`)
  })

  it("should not mark an item without any stages as done", () => {
    expect(show([{ forEach: "piece", items: [buildPiece("Empty", [])] }, current("Final review")])).toBe(`
▌ one  ▸ piece (○ 1)  ● Final review
`)
  })

  it("should show a title with a line break on one line", () => {
    const pieces = [buildPiece("Show the\nerrors", [current("Build")])]

    expect(show([{ forEach: "piece", items: pieces }])).toBe(`
▌ one                 ▸ piece (● 1)
▌ 1  Show the errors  ● Build
`)
  })

  it("should give each mark its color", () => {
    const workflow = toWorkflow([done("A"), todo("B"), current("C"), todo("D"), { forEach: "piece", items: [] }])

    expect(formatDisplay(workflow, TAGGED, WIDE)).toStrictEqual([
      "<accent>▌</> *one*  <success>✓</> <muted>A</>  <warning>–</> <warning>B</>  <accent>●</> <accent>*C*</>  <dim>○</> <dim>D</>  <dim>○</> <dim>piece</>",
    ])
  })

  it("should color an item's label and what's around a loop's items", () => {
    const workflow = toWorkflow([{ forEach: "piece", items: [buildPiece("Read", [current("Build")])] }])

    const [workflowLine, itemLine] = formatDisplay(workflow, TAGGED, WIDE)

    expect(workflowLine).toEndWith("  <muted>▸ piece (</><accent>●</> <accent>*1*</><muted>)</>")
    expect(itemLine).toStartWith("<accent>▌</> <accent>1</>  Read  ")
  })

  it("should wrap to under the first stage, and cut off a title that takes up too much room", () => {
    const pieces = [buildPiece("Show the output of a command", [current("Build"), todo("Review"), todo("Commit")])]

    expect(show([{ forEach: "piece", items: pieces }, todo("Final review"), todo("Learn")], 39)).toBe(`
▌ one           ▸ piece (● 1)
▌               ○ Final review  ○ Learn
▌ 1  Show the…  ● Build  ○ Review
▌               ○ Commit
`)
  })

  it("should keep the parentheses with the first and last item when a loop wraps", () => {
    const titles = ["Read", "Show", "Color"]
    const pieces = titles.map((title) => buildPiece(title, [todo("Build")]))

    expect(show([current("Plan"), { forEach: "piece", items: pieces }], 22)).toBe(`
▌ one  ● Plan
▌      ▸ piece (○ 1
▌      ○ 2  ○ 3)
`)
  })

  it("should color an error", () => {
    const lines = formatDisplay(err("failed to load it", undefined), TAGGED, WIDE)

    expect(lines).toStrictEqual(["<accent>▌</> <error>Failed to load it</>"])
  })

  it("should wrap an error that has more than one line", () => {
    const lines = formatDisplay(err("the first long mistake\nThe second one", undefined), PLAIN, 16)

    expect(lines).toStrictEqual(["▌ The first long", "▌ mistake", "▌ The second one"])
  })

  it("should never be wider than the terminal", () => {
    const pieces = [
      buildPiece("Read the output", [current("Build"), todo("Commit")]),
      buildPiece("Show the output", [todo("Build")]),
    ]
    const workflow = toWorkflow([done("Plan"), { forEach: "piece", items: pieces }, todo("Final review")])
    const widths = Array.from({ length: 80 }, (_width, index) => index + 10)
    const error = err("failed to load it", undefined)
    const tooNarrow = widths.filter((width) => {
      const lines = [...formatDisplay(workflow, PLAIN, width), ...formatDisplay(error, PLAIN, width)]
      return lines.some((line) => visibleWidth(line) > width)
    })

    expect(tooNarrow).toStrictEqual([])
  })
})
