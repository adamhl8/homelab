import { describe, expect, it } from "bun:test"

import type { Item, ListEntry } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import {
  findCurrentStage,
  formatStageList,
  listPlaces,
} from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

const buildStage = (name: string) => ({ name, done: false, current: false })
const buildLoop = (forEach: string, items: Item[]) => ({ forEach, items })
const buildItems = (count: number, stages: ListEntry[]): Item[] =>
  Array.from({ length: count }, () => ({ title: "An item", stages }))

const listLabels = (stages: ListEntry[]) =>
  listPlaces({ stages }).flatMap((place) => (place.kind === "loop" ? [] : [place.label]))

describe("formatStageList", () => {
  it("should show the marks, the items, and the loops without any", () => {
    const subPieces = buildLoop("sub-piece", [
      { title: "Returning it", stages: [{ ...buildStage("Rundown"), done: true }, buildStage("Build")] },
      { title: "Printing it", stages: [{ name: "Rundown", done: true, current: true }, buildStage("Build")] },
    ])
    const pieces = buildLoop("piece", [
      { title: "Show the output", stages: [subPieces, buildStage("Commit")] },
      { title: "Show the errors", stages: [buildLoop("sub-piece", []), buildStage("Commit")] },
    ])
    const stages = [{ ...buildStage("Plan"), done: true }, pieces, buildStage("Final review")]

    expect(formatStageList({ stages })).toBe(
      `
Plan (done)
1 Show the output
  1a Returning it: Rundown (done), Build
  1b Printing it: Rundown (done, current), Build
  1 Commit
2 Show the errors
  (no sub-piece yet)
  2 Commit
Final review
`.trim(),
    )
  })

  it("should show each stage of a workflow without loops on its own line", () => {
    const stages = [buildStage("Plan"), buildStage("Build")]

    expect(formatStageList({ stages })).toBe("Plan\nBuild")
  })

  it("should show an item that has no stages left", () => {
    const pieces = buildLoop("piece", buildItems(1, []))

    expect(formatStageList({ stages: [pieces] })).toBe("1 An item")
  })
})

describe("listPlaces", () => {
  it("should take turns between numbers and letters, in the order the stages run", () => {
    const tasks = buildLoop("task", buildItems(1, [buildStage("Test")]))
    const subPieces = buildLoop("sub-piece", buildItems(2, [tasks, buildStage("Build")]))
    const pieces = buildLoop("piece", buildItems(1, [subPieces, buildStage("Commit")]))

    expect(listLabels([buildStage("Plan"), pieces])).toStrictEqual([
      "Plan",
      "1",
      "1a",
      "1a1",
      "1a1 Test",
      "1a Build",
      "1b",
      "1b1",
      "1b1 Test",
      "1b Build",
      "1 Commit",
    ])
  })

  it("should keep counting in letters after z", () => {
    const subPieces = buildLoop("sub-piece", buildItems(703, []))
    const pieces = buildLoop("piece", buildItems(1, [subPieces]))
    const [, ...labels] = listLabels([pieces])

    expect([0, 25, 26, 52, 702].map((index) => labels[index])).toStrictEqual(["1a", "1z", "1aa", "1ba", "1aaa"])
  })
})

describe("findCurrentStage", () => {
  it("should find a stage inside an item", () => {
    const stage = { ...buildStage("Build"), current: true }
    const pieces = buildLoop("piece", buildItems(1, [stage]))

    expect(findCurrentStage({ stages: [pieces] })).toMatchObject({
      label: "1 Build",
      stage,
    })
  })

  it("should find nothing in a finished workflow", () => {
    expect(findCurrentStage({ stages: [buildStage("Plan")] })).toBeUndefined()
  })
})
