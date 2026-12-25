import { afterAll, beforeAll, describe, expect, it } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import bun from "bun"
import { isErr, messageChain } from "ts-explicit-errors"

import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import { createProgress, loadProgress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"

type Item = NonNullable<Progress["items"][string]>[number]

const EMPTY: Progress = { done: false, stages: {}, items: {} }

let tempDir: string
let config: WorkflowConfig

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "workflow-progress-"))

  const fixture = await loadWorkflowConfig(path.join(import.meta.dir, "fixtures/workflow.json"))
  if (isErr(fixture)) throw new Error(messageChain(fixture))
  config = fixture
})

afterAll(async () => {
  await rm(tempDir, { recursive: true })
})

/** Gives each test a workflow of its own, because the tests run at the same time. */
const getPaths = () => {
  const workflowDir = path.join(tempDir, bun.randomUUIDv7())
  return { workflowDir, progressPath: path.join(workflowDir, "progress.json") }
}

describe("createProgress", () => {
  it("should create a workflow with nothing done", async () => {
    const { workflowDir } = getPaths()

    expect(await createProgress(workflowDir)).toBeUndefined()
    expect(await loadProgress(workflowDir, config)).toStrictEqual(EMPTY)
  })

  it("should refuse a workflow that already exists and leave it alone", async () => {
    const { workflowDir, progressPath } = getPaths()
    const progressText = JSON.stringify({ ...EMPTY, stages: { Plan: "done" } })
    await bun.write(progressPath, progressText)

    const result = await createProgress(workflowDir)
    if (!isErr(result)) throw new Error("the workflow was created again")

    expect(messageChain(result)).toStartWith(`failed to create the progress at '${progressPath}' -> EEXIST`)
    expect(await bun.file(progressPath).text()).toBe(progressText)
  })
})

describe("loadProgress", () => {
  const subPiece: Item = { ...EMPTY, title: "Returning it", stages: { Build: "done", Comments: "requested" } }
  const piece: Item = { ...EMPTY, title: "Show the output", items: { "sub-piece": [subPiece] } }

  it.each<[string, Progress]>([
    ["items and their stages", { ...EMPTY, stages: { Plan: "skipped" }, items: { piece: [piece] } }],
    [
      "finished items in a loop the config doesn't have",
      { ...EMPTY, items: { part: [{ ...piece, done: true }], piece: [piece] } },
    ],
    [
      "a finished item with a loop the config doesn't have",
      { ...EMPTY, items: { piece: [{ ...piece, done: true, items: { task: [subPiece] } }] } },
    ],
    ["a finished workflow with a loop the config doesn't have", { ...EMPTY, done: true, items: { part: [piece] } }],
  ])("should load %s", async (_case, progress) => {
    const { workflowDir, progressPath } = getPaths()
    await bun.write(progressPath, JSON.stringify(progress))

    expect(await loadProgress(workflowDir, config)).toStrictEqual(progress)
  })

  it.each([
    [
      "an unknown status",
      { ...EMPTY, items: { piece: [{ ...piece, stages: { Commit: "finished" } }] } },
      'items.piece[0].stages.Commit must be "done", "requested" or "skipped"',
    ],
    [
      "an unknown field in an item",
      { ...EMPTY, items: { piece: [{ ...piece, items: { "sub-piece": [{ ...subPiece, titel: "" }] } }] } },
      'items.piece[0].items["sub-piece"][0].titel must be removed',
    ],
    [
      "unfinished items in a loop the config doesn't have",
      { ...EMPTY, items: { part: [piece] } },
      "items.part must be a loop in the workflow config, because it has unfinished items",
    ],
    [
      "unfinished items in a nested loop the config doesn't have",
      { ...EMPTY, items: { piece: [piece, { ...piece, items: { task: [subPiece] } }] } },
      "items.piece[1].items.task must be a loop in the workflow config, because it has unfinished items",
    ],
  ])("should refuse %s and name the field", async (_case, content, reason) => {
    const { workflowDir, progressPath } = getPaths()
    await bun.write(progressPath, JSON.stringify(content))

    const progress = await loadProgress(workflowDir, config)
    if (!isErr(progress)) throw new Error("the progress was accepted")

    expect(messageChain(progress)).toBe(`failed to validate the progress at '${progressPath}' -> ${reason}`)
  })
})
