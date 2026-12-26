import { describe, expect, it } from "bun:test"
import path from "node:path"

import type { Result } from "ts-explicit-errors"
import { isErr, messageChain } from "ts-explicit-errors"

import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import type { NewItems, NewStage } from "#hosts/macbook/files/pi/extensions/workflow/stage-list-changes.ts"
import {
  addItems,
  addStage,
  finishWorkflow,
  goToStage,
  removeItem,
  removeStage,
  renameItem,
  startProgress,
} from "#hosts/macbook/files/pi/extensions/workflow/stage-list-changes.ts"
import { formatStageList } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

const unwrap = <T>(result: Result<T>): T => {
  if (isErr(result)) throw new Error(messageChain(result))
  return result
}

const CONFIG = unwrap(await loadWorkflowConfig(path.join(import.meta.dir, "fixtures/workflow.yaml")))

type Change = (progress: Progress) => Result<Progress>

const go =
  (stage: string, skipped = false): Change =>
  (progress) =>
    goToStage(progress, { stage, skipped })

const add =
  (newItems: NewItems, config: WorkflowConfig = CONFIG): Change =>
  (progress) =>
    addItems(progress, newItems, config)

const addOne =
  (newStage: NewStage, config: WorkflowConfig = CONFIG): Change =>
  (progress) =>
    addStage(progress, newStage, config)

const rename =
  (item: string, title: string): Change =>
  (progress) =>
    renameItem(progress, { item, title })

const removeOneStage =
  (stage: string): Change =>
  (progress) =>
    removeStage(progress, stage)

const removeOneItem =
  (item: string): Change =>
  (progress) =>
    removeItem(progress, item)

const applyChanges = (progress: Progress, ...changes: Change[]) => {
  let changedProgress = progress
  for (const change of changes) changedProgress = unwrap(change(changedProgress))
  return changedProgress
}

const NEW = startProgress(CONFIG)

const BUILDING_1B = applyChanges(
  NEW,
  add({
    items: [
      { title: "Output", items: [{ title: "Return" }, { title: "Print" }, { title: "Color" }] },
      { title: "Errors", items: [{ title: "Catch" }] },
    ],
  }),
  go("1a Rundown"),
  go("1a Build"),
  go("1b Rundown"),
  go("1b Build"),
)

const showAfter = (progress: Progress, ...changes: Change[]) =>
  `\n${formatStageList(applyChanges(progress, ...changes))}\n`

const getRefusal = (progress: Progress, change: Change) => {
  const result = change(progress)
  if (!isErr(result)) throw new Error("the change was accepted")
  return messageChain(result)
}

describe("startProgress", () => {
  it("should start at the first stage, without the optional ones", () => {
    expect(NEW).toStrictEqual({
      stages: [
        { name: "Plan", done: false, current: true },
        { forEach: "piece", items: [] },
        { name: "Final review", done: false, current: false },
      ],
    })
  })
})

describe("goToStage", () => {
  it("should mark the stage it leaves as done when it goes forward", () => {
    expect(showAfter(BUILDING_1B, go("1c Rundown"))).toBe(`
Plan (done)
1 Output
  1a Return: Rundown (done), Build (done)
  1b Print: Rundown (done), Build (done)
  1c Color: Rundown (current), Build
  1 Commit
2 Errors
  2a Catch: Rundown, Build
  2 Commit
Final review
`)
  })

  it("should not mark a skipped stage, or the ones it passes", () => {
    expect(showAfter(BUILDING_1B, go("1 Commit", true))).toBe(`
Plan (done)
1 Output
  1a Return: Rundown (done), Build (done)
  1b Print: Rundown (done), Build
  1c Color: Rundown, Build
  1 Commit (current)
2 Errors
  2a Catch: Rundown, Build
  2 Commit
Final review
`)
  })

  it("should keep every mark when it goes back", () => {
    expect(showAfter(BUILDING_1B, go("1a Rundown"))).toBe(`
Plan (done)
1 Output
  1a Return: Rundown (done, current), Build (done)
  1b Print: Rundown (done), Build
  1c Color: Rundown, Build
  1 Commit
2 Errors
  2a Catch: Rundown, Build
  2 Commit
Final review
`)
  })

  it("should change nothing when it's already there", () => {
    expect(applyChanges(BUILDING_1B, go("1b Build"))).toStrictEqual(BUILDING_1B)
  })
})

describe("finishWorkflow", () => {
  it.each([
    ["done", false, "Final review (done)"],
    ["unmarked when it's skipped", true, "Final review"],
  ])("should leave no current stage, and the last one %s", (_case, skipped, expected) => {
    const progress = finishWorkflow(applyChanges(NEW, go("Final review")), { skipped })

    expect(formatStageList(progress)).toBe(`Plan (done)\n(no piece yet)\n${expected}`)
  })
})

describe("addItems", () => {
  it("should split the item the workflow is on, and stay on the same stage", () => {
    expect(
      showAfter(
        BUILDING_1B,
        rename("1b", "Print one"),
        add({ items: [{ title: "Print two" }, { title: "Print three" }], after: "1b" }),
      ),
    ).toBe(`
Plan (done)
1 Output
  1a Return: Rundown (done), Build (done)
  1b Print one: Rundown (done), Build (current)
  1c Print two: Rundown, Build
  1d Print three: Rundown, Build
  1e Color: Rundown, Build
  1 Commit
2 Errors
  2a Catch: Rundown, Build
  2 Commit
Final review
`)
  })

  it("should move the marks with their items when it adds one before them", () => {
    expect(showAfter(BUILDING_1B, add({ items: [{ title: "Setup" }], before: "1" }))).toBe(`
Plan (done)
1 Setup
  (no sub-piece yet)
  1 Commit
2 Output
  2a Return: Rundown (done), Build (done)
  2b Print: Rundown (done), Build (current)
  2c Color: Rundown, Build
  2 Commit
3 Errors
  3a Catch: Rundown, Build
  3 Commit
Final review
`)
  })

  it("should add to the end, and inside an item with and without others in it", () => {
    expect(
      showAfter(
        NEW,
        add({ items: [{ title: "Output" }] }),
        add({ items: [{ title: "Errors" }] }),
        add({ items: [{ title: "Return" }], in: "1" }),
        add({ items: [{ title: "Print" }], in: "1" }),
      ),
    ).toBe(`
Plan (current)
1 Output
  1a Return: Rundown, Build
  1b Print: Rundown, Build
  1 Commit
2 Errors
  (no sub-piece yet)
  2 Commit
Final review
`)
  })

  it("should use the stages the config has now", () => {
    const config: WorkflowConfig = {
      stages: [{ forEach: "part", stages: [{ name: "Do", prompt: "Do it.", use: [], optional: false }] }],
    }

    expect(showAfter(NEW, add({ items: [{ title: "Output" }] }, config))).toBe(`
Plan (current)
1 Output: Do
Final review
`)
  })

  const items = [{ title: "A" }]

  it.each<[string, Change, string]>([
    ["next to an item that doesn't exist", add({ items, after: "1d" }), "there's no item named '1d'"],
    ["in an item that doesn't exist", add({ items, in: "3" }), "there's no item named '3'"],
    ["in an item without a loop", add({ items, in: "1a" }), "1a can't have items in it"],
    [
      "that are nested too deep",
      add({ items: [{ title: "A", items: [{ title: "B", items }] }] }),
      "'B' can't have items in it",
    ],
    [
      "to a loop the config doesn't have anymore",
      add({ items, in: "1" }, { stages: [{ forEach: "piece", stages: [] }] }),
      "the workflow's config doesn't have a loop there anymore",
    ],
  ])("should refuse items %s", (_case, change, reason) => {
    expect(getRefusal(BUILDING_1B, change)).toBe(reason)
  })

  it("should refuse items when the workflow has no loop", () => {
    expect(getRefusal({ stages: [] }, add({ items }))).toBe("the workflow can't have items in it")
  })
})

describe("renameItem", () => {
  it("should refuse an item that doesn't exist", () => {
    expect(getRefusal(BUILDING_1B, rename("1d", "Print"))).toBe("there's no item named '1d'")
  })
})

describe("addStage", () => {
  it("should add stages from the config and one-offs, at any depth", () => {
    expect(
      showAfter(
        BUILDING_1B,
        addOne({ stage: "Comments", after: "1b Build" }),
        addOne({ stage: "Migrate", prompt: "Migrate the data.", before: "1 Commit" }),
        addOne({ stage: "PR", after: "Final review" }),
      ),
    ).toBe(`
Plan (done)
1 Output
  1a Return: Rundown (done), Build (done)
  1b Print: Rundown (done), Build (current), Comments
  1c Color: Rundown, Build
  1 Migrate
  1 Commit
2 Errors
  2a Catch: Rundown, Build
  2 Commit
Final review
PR
`)
  })

  it("should keep the prompt of a one-off, because the config doesn't have it", () => {
    const progress = applyChanges(NEW, addOne({ stage: "Migrate", prompt: "Migrate the data.", after: "Plan" }))

    expect(progress.stages[1]).toStrictEqual({
      name: "Migrate",
      done: false,
      current: false,
      prompt: "Migrate the data.",
    })
  })

  it("should bring back a stage that was removed", () => {
    const progress = applyChanges(
      BUILDING_1B,
      removeOneStage("1c Rundown"),
      addOne({ stage: "Rundown", before: "1c Build" }),
    )

    expect(progress).toStrictEqual(BUILDING_1B)
  })

  it.each<[string, Change, string]>([
    [
      "that isn't in the config, and list the ones that could be added",
      addOne({ stage: "Review", after: "1b Build" }),
      "the workflow's config doesn't have a stage named 'Review' there. Stages you can add there: Comments",
    ],
    [
      "that isn't in the config when there's nothing to add",
      addOne({ stage: "Review", after: "1 Commit" }),
      "the workflow's config doesn't have a stage named 'Review' there",
    ],
    [
      "from a loop the config doesn't have anymore",
      addOne({ stage: "Comments", after: "1b Build" }, { stages: [] }),
      "the workflow's config doesn't have a stage named 'Comments' there",
    ],
    ["that's already there", addOne({ stage: "Rundown", after: "1b Build" }), "there's already a '1b Rundown'"],
    ["next to one that doesn't exist", addOne({ stage: "Comments", after: "1b" }), "there's no stage named '1b'"],
  ])("should refuse a stage %s", (_case, change, reason) => {
    expect(getRefusal(BUILDING_1B, change)).toBe(reason)
  })
})

describe("removing", () => {
  it("should stay on the same stage when an item before it goes", () => {
    expect(showAfter(BUILDING_1B, removeOneItem("1a"), removeOneItem("2"), removeOneStage("1b Rundown"))).toBe(`
Plan (done)
1 Output
  1a Print: Rundown (done), Build (current)
  1b Color: Build
  1 Commit
Final review
`)
  })

  it.each<[string, Change, string]>([
    ["the current stage", removeOneStage("1b Build"), "1b Build is the current stage, go to another one first"],
    ["the item it's in", removeOneItem("1b"), "1b has the current stage in it, go to another one first"],
    ["an item further out", removeOneItem("1"), "1 has the current stage in it, go to another one first"],
    ["a stage that doesn't exist", removeOneStage("Build"), "there's no stage named 'Build'"],
    ["an item that doesn't exist", removeOneItem("1d"), "there's no item named '1d'"],
  ])("should refuse to remove %s", (_case, change, reason) => {
    expect(getRefusal(BUILDING_1B, change)).toBe(reason)
  })
})

describe("every change", () => {
  it.each<[string, Change]>([
    ["goToStage", go("1c Build")],
    ["finishWorkflow", (progress) => finishWorkflow(progress, {})],
    ["addItems", add({ items: [{ title: "A" }], before: "1b" })],
    ["renameItem", rename("1b", "A")],
    ["addStage", addOne({ stage: "Comments", after: "1b Build" })],
    ["removeStage", removeOneStage("1 Commit")],
    ["removeItem", removeOneItem("2")],
  ])("should leave the progress it's given alone in %s", (_name, change) => {
    const before = structuredClone(BUILDING_1B)

    expect(applyChanges(BUILDING_1B, change)).not.toStrictEqual(before)
    expect(BUILDING_1B).toStrictEqual(before)
  })
})
