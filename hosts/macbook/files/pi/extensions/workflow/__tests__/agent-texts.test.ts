import { describe, expect, it } from "bun:test"
import path from "node:path"

import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent"
import type { Result } from "ts-explicit-errors"
import { isErr, messageChain } from "ts-explicit-errors"

import { buildStageText } from "#hosts/macbook/files/pi/extensions/workflow/agent-texts.ts"
import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import {
  addItems,
  addStage,
  goToStage,
  startProgress,
} from "#hosts/macbook/files/pi/extensions/workflow/stage-list-changes.ts"
import { findCurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

const unwrap = <T>(result: Result<T>): T => {
  if (isErr(result)) throw new Error(messageChain(result))
  return result
}

const CONFIG = unwrap(await loadWorkflowConfig(path.join(import.meta.dir, "fixtures/workflow.yaml")))
const NEW = startProgress(CONFIG)
const ITEMS = [{ title: "Output", items: [{ title: "Return" }, { title: "Print" }] }, { title: "Errors" }]
const WITH_ITEMS = unwrap(addItems(NEW, { items: ITEMS }, CONFIG))

const buildCommand = (source: "skill" | "prompt", name: string, filePath: string): SlashCommandInfo => ({
  name,
  source,
  sourceInfo: { path: filePath, source: "local", scope: "user", origin: "top-level" },
})
const COMMANDS = [
  buildCommand("skill", "skill:brainstorming", "/skills/brainstorming/SKILL.md"),
  buildCommand("prompt", "cleanup-comments", "/prompts/cleanup-comments.md"),
]

interface Resources {
  config?: WorkflowConfig
  commands?: SlashCommandInfo[]
}

const buildTextAt = (progress: Progress, stage: string, resources: Resources = {}) => {
  const { config = CONFIG, commands = COMMANDS } = resources
  const changedProgress = unwrap(goToStage(progress, { stage }))
  const currentStage = findCurrentStage(changedProgress)
  if (!currentStage) throw new Error("the run is finished")
  const run = {
    name: "one",
    workflow: "feature",
    dir: "/project/.workflow/one",
    progress: changedProgress,
    currentStage,
  }
  const { content } = buildStageText(run, config, commands)
  return `\n${content}\n`
}

const getNextLine = (progress: Progress, stage: string) => buildTextAt(progress, stage).split("\n").at(2)

describe("buildStageText", () => {
  it("should say where the run is, what to do, and what to follow", () => {
    expect(buildTextAt(NEW, "Plan")).toBe(`
Workflow "feature", now at Plan.
Next: the first piece, which hasn't been added yet.
This run is named "one". Its folder is /project/.workflow/one

Write the plan.

Read and follow: /skills/brainstorming/SKILL.md

Stages you can add here: PR
`)
  })

  it("should name the items the stage is in, and leave out what the stage doesn't have", () => {
    const progress = unwrap(addStage(WITH_ITEMS, { stage: "Comments", after: "1b Build" }, CONFIG))

    expect(buildTextAt(progress, "1b Build")).toBe(`
Workflow "feature", now at 1b Build (Output > Print).
Next: 1b Comments.
This run is named "one". Its folder is /project/.workflow/one

Build it.
`)
  })

  it("should give the arguments of what the stage uses", () => {
    const progress = unwrap(addStage(WITH_ITEMS, { stage: "Comments", after: "1b Build" }, CONFIG))

    expect(buildTextAt(progress, "1b Comments")).toBe(`
Workflow "feature", now at 1b Comments (Output > Print).
Next: 1 Commit.
This run is named "one". Its folder is /project/.workflow/one

Read and follow: /prompts/cleanup-comments.md
Its arguments: everything since the last commit
`)
  })

  it.each([
    ["the first stage of the items", "Plan", "Next: 1a Rundown."],
    ["a stage in the same item", "1a Rundown", "Next: 1a Build."],
    ["a stage in the next item", "1a Build", "Next: 1b Rundown."],
    ["an item that has no items yet", "1 Commit", "Next: the first sub-piece in 2, which hasn't been added yet."],
    ["a stage after the items", "2 Commit", "Next: Final review."],
    ["nothing", "Final review", "This is the last stage."],
  ])("should say that %s is next", (_case, stage, expected) => {
    expect(getNextLine(WITH_ITEMS, stage)).toBe(expected)
  })

  it("should use the prompt of a one-off as text, even when it ends like a path", () => {
    const newStage = { stage: "Migrate", prompt: "Follow docs/migrate.md", after: "Plan" }
    const progress = unwrap(addStage(NEW, newStage, CONFIG))

    expect(buildTextAt(progress, "Migrate")).toContain("\n\nFollow docs/migrate.md\n")
  })

  it("should say so when the config doesn't have the stage anymore", () => {
    const text = buildTextAt(NEW, "Plan", { config: { stages: [] } })

    expect(text).toContain("\n\nThe workflow's config doesn't have this stage anymore.\n")
  })

  it("should say so when Pi doesn't have what the stage uses", () => {
    const text = buildTextAt(NEW, "Plan", { commands: [] })

    expect(text).toContain('\n\nPi doesn\'t have "brainstorming", which this stage uses.\n')
  })
})
