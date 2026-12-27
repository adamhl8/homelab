import { describe, expect, it } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import process from "node:process"

import { makeTempDir } from "@adamhl8/configs/test"
import bun, { $ } from "bun"
import { isErr, messageChain } from "ts-explicit-errors"

import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import { createRun, loadRun, saveProgress, toRunName } from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"

const PLAN = { name: "Plan", done: true, current: false }
const BUILD = { name: "Build", done: false, current: true, prompt: "Build it." }
const PROGRESS: Progress = {
  stages: [PLAN, { forEach: "piece", items: [{ title: "Output", stages: [BUILD, { forEach: "task", items: [] }] }] }],
}

const createPaths = async () => {
  const projectDir = await makeTempDir()
  const runDir = path.join(projectDir, ".workflow/one")
  return { projectDir, runDir, progressPath: path.join(runDir, "progress.json") }
}

const loadProgress = async (projectDir: string) => {
  const run = await loadRun(projectDir, "one")
  return isErr(run) ? run : run.progress
}

describe("createRun", () => {
  it("should keep the run's folder out of git", async () => {
    const projectDir = await mkdtemp(path.join(tmpdir(), "saved-runs-"))
    await createRun(projectDir, "command-output", { stages: [] })
    await bun.write(path.join(projectDir, ".workflow/command-output/plan.md"), "The plan.")
    await bun.write(path.join(projectDir, "index.ts"), "")
    // Drop git's own variables, because in a worktree the commit hook gets a `GIT_DIR` that points at the real repo.
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")))
    await $`git init --quiet`.cwd(projectDir).env(env)

    // Leave out the user's own ignore file, so only the one in `.workflow` counts.
    const git = $`git -c core.excludesFile=/dev/null status --porcelain --untracked-files=all`
    const status = await git.cwd(projectDir).env(env).text()
    await rm(projectDir, { recursive: true })

    expect(status).toBe("?? index.ts\n")
  })

  it("should save progress that loads again", async () => {
    const { projectDir } = await createPaths()

    expect(await createRun(projectDir, "one", PROGRESS)).toBeUndefined()
    expect(await loadProgress(projectDir)).toStrictEqual(PROGRESS)
  })

  it("should refuse a run that already exists and leave it alone", async () => {
    const { projectDir, runDir } = await createPaths()
    await createRun(projectDir, "one", PROGRESS)

    const result = await createRun(projectDir, "one", { stages: [] })
    if (!isErr(result)) throw new Error("the run was created again")

    expect(messageChain(result)).toStartWith(`failed to create the run at '${runDir}' -> EEXIST`)
    expect(await loadProgress(projectDir)).toStrictEqual(PROGRESS)
  })
})

describe("toRunName", () => {
  it.each([
    ["command-output", "command-output"],
    ["  Command   Output ", "command-output"],
    ["ENG-761", "eng-761"],
  ])("should turn '%s' into '%s'", (input, name) => {
    expect(toRunName(input)).toBe(name)
  })

  it.each(["", "..", "../output", "a/b", "a.b", "-a", "a-", "a--b", "caf\u00E9"])("should refuse '%s'", (input) => {
    expect(isErr(toRunName(input))).toBe(true)
  })
})

describe("saveProgress", () => {
  it("should replace the progress", async () => {
    const { projectDir, runDir } = await createPaths()
    await createRun(projectDir, "one", PROGRESS)

    expect(await saveProgress(runDir, { stages: [PLAN] })).toBeUndefined()
    expect(await loadProgress(projectDir)).toStrictEqual({ stages: [PLAN] })
  })
})

describe("loadRun", () => {
  it("should refuse an unknown field in an item and name it", async () => {
    const { projectDir, progressPath } = await createPaths()
    const item = { title: "Output", stages: [], titel: "" }
    await bun.write(progressPath, JSON.stringify({ stages: [PLAN, { forEach: "piece", items: [item] }] }))

    const progress = await loadProgress(projectDir)
    if (!isErr(progress)) throw new Error("the progress was accepted")

    expect(messageChain(progress)).toStartWith(`failed to validate the progress at '${progressPath}' -> `)
    expect(messageChain(progress)).toContain("stages[1].items[0].titel must be removed")
  })
})
