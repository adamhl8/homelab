import { describe, expect, it } from "bun:test"

import type { Loop, Stage, WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { findCurrentStage, formatCurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/current-stage.ts"
import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"

type Item = NonNullable<Progress["items"][string]>[number]

const buildStage = (name: string, optional = false): Stage => ({
  name,
  description: `Do ${name}.`,
  use: [],
  doneWhen: ["agent"],
  optional,
  compact: false,
})

const BUILD = buildStage("Build")

const buildConfig = (subPieceStages: Stage[]): WorkflowConfig => {
  const subPieces: Loop = { forEach: "sub-piece", compact: false, stages: subPieceStages }
  const pieces: Loop = { forEach: "piece", compact: false, stages: [subPieces, buildStage("Commit")] }
  return { stages: [buildStage("Plan"), pieces, buildStage("Final review")] }
}

const CONFIG = buildConfig([BUILD, buildStage("Comments", true)])
const CONFIG_WITH_NEW_STAGE = buildConfig([buildStage("Rundown"), BUILD])

const buildSubPiece = (stages: Item["stages"]): Item => ({ title: "A sub-piece", done: false, stages, items: {} })

const NOT_BUILT = buildSubPiece({})
const BUILT = buildSubPiece({ Build: "done" })
const BUILD_SKIPPED = buildSubPiece({ Build: "skipped" })
const COMMENTS_REQUESTED = buildSubPiece({ Build: "done", Comments: "requested" })
const COMMENTS_DONE = buildSubPiece({ Build: "done", Comments: "done" })

const buildPiece = (subPieces: Item[]): Item => ({
  title: "A piece",
  done: false,
  stages: {},
  items: { "sub-piece": subPieces },
})

const COMMITTED: Item = { ...buildPiece([BUILT]), stages: { Commit: "done" } }

const buildProgress = (pieces: Item[]): Progress => ({
  done: false,
  stages: { Plan: "done" },
  items: { piece: pieces },
})

const describeCurrentStage = (config: WorkflowConfig, progress: Progress) => {
  const currentStage = findCurrentStage(config, progress)
  return currentStage ? formatCurrentStage(currentStage) : "finished"
}

describe("findCurrentStage", () => {
  it("should give the stage and the items it's in", () => {
    const progress = buildProgress([COMMITTED, buildPiece([BUILT, { ...NOT_BUILT, title: "Printing it" }])])

    expect(findCurrentStage(CONFIG, progress)).toStrictEqual({
      stage: BUILD,
      items: [
        { forEach: "piece", index: 1, title: "A piece" },
        { forEach: "sub-piece", index: 1, title: "Printing it" },
      ],
    })
  })

  it.each<[string, Progress, string]>([
    ["the first stage of a new workflow", { done: false, stages: {}, items: {} }, "Plan"],
    ["the first item once a loop starts", buildProgress([buildPiece([NOT_BUILT, NOT_BUILT])]), "1a Build"],
    ["the next sub-piece", buildProgress([buildPiece([BUILT, NOT_BUILT])]), "1b Build"],
    ["the piece's own stages after its last sub-piece", buildProgress([buildPiece([BUILT, BUILT])]), "1 Commit"],
    ["the next piece", buildProgress([COMMITTED, buildPiece([NOT_BUILT])]), "2a Build"],
    ["the stage after a loop", buildProgress([COMMITTED]), "Final review"],
    ["a requested stage", buildProgress([buildPiece([COMMENTS_REQUESTED, NOT_BUILT])]), "1a Comments"],
    [
      "the stage after a requested one that's done",
      buildProgress([buildPiece([COMMENTS_DONE, NOT_BUILT])]),
      "1b Build",
    ],
    ["the stage after a skipped one", buildProgress([buildPiece([BUILD_SKIPPED])]), "1 Commit"],
    ["a stage reopened in an earlier item", buildProgress([buildPiece([NOT_BUILT, BUILT, NOT_BUILT])]), "1a Build"],
    ["where it was once a reopened stage is done", buildProgress([buildPiece([BUILT, BUILT, NOT_BUILT])]), "1c Build"],
  ])("should find %s", (_case, progress, expected) => {
    expect(describeCurrentStage(CONFIG, progress)).toBe(expected)
  })

  it("should find nothing once every stage is done", () => {
    const progress: Progress = { ...buildProgress([COMMITTED]), stages: { Plan: "done", "Final review": "done" } }

    expect(findCurrentStage(CONFIG, progress)).toBeUndefined()
  })

  it("should go back for a stage added to the config when an item is unfinished", () => {
    const progress = buildProgress([buildPiece([BUILT, NOT_BUILT])])

    expect(describeCurrentStage(CONFIG_WITH_NEW_STAGE, progress)).toBe("1a Rundown")
  })

  it("should not go back for a stage added to the config when an item is finished", () => {
    const finishedPiece = { ...COMMITTED, done: true }
    const finishedSubPiece = { ...BUILT, done: true }
    const progress = buildProgress([finishedPiece, buildPiece([finishedSubPiece, NOT_BUILT])])

    expect(describeCurrentStage(CONFIG_WITH_NEW_STAGE, progress)).toBe("2b Rundown")
  })

  it("should not go back for a stage added to the config when the workflow is finished", () => {
    const progress = { ...buildProgress([COMMITTED]), done: true }

    expect(findCurrentStage(CONFIG_WITH_NEW_STAGE, progress)).toBeUndefined()
  })
})

describe("formatCurrentStage", () => {
  it.each([
    [[], "Build"],
    [[0], "1 Build"],
    [[2, 2], "3c Build"],
    [[2, 2, 0], "3c1 Build"],
    [[9, 25], "10z Build"],
    [[0, 26], "1aa Build"],
    [[0, 52], "1ba Build"],
    [[0, 702], "1aaa Build"],
  ])("should format the indexes %j as '%s'", (indexes, expected) => {
    const items = indexes.map((index) => ({ forEach: "piece", index, title: "A piece" }))

    expect(formatCurrentStage({ stage: BUILD, items })).toBe(expected)
  })
})
