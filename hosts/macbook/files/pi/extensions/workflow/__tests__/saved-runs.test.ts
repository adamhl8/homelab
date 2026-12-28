import { describe, expect, it } from "bun:test"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import process from "node:process"

import { makeTempDir } from "@adamhl8/configs/test"
import bun, { $ } from "bun"
import { isErr, messageChain } from "ts-explicit-errors"

import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import {
  checkRunName,
  createRun,
  loadRun,
  saveProgress,
} from "#hosts/macbook/files/pi/extensions/workflow/saved-runs.ts"

const PLAN = { name: "Plan", done: true, current: false }
const BUILD = { name: "Build", done: false, current: true, prompt: "Build it." }
const NEW_RUN = { name: "one", workflow: "feature" }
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
    await createRun(projectDir, { name: "command-output", workflow: "feature", progress: { stages: [] } })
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

  it("should leave a changed ignore file alone", async () => {
    const { projectDir } = await createPaths()
    const ignoreFile = bun.file(path.join(projectDir, ".workflow/.gitignore"))
    await createRun(projectDir, { ...NEW_RUN, progress: PROGRESS })
    await ignoreFile.write("progress.json\n")

    expect(await createRun(projectDir, { ...NEW_RUN, name: "two", progress: PROGRESS })).toBeUndefined()
    expect(await ignoreFile.text()).toBe("progress.json\n")
  })

  it("should save a run that loads again", async () => {
    const { projectDir, runDir } = await createPaths()

    expect(await createRun(projectDir, { ...NEW_RUN, progress: PROGRESS })).toBeUndefined()
    expect(await loadRun(projectDir, "one")).toMatchObject({ ...NEW_RUN, dir: runDir, progress: PROGRESS })
  })

  it("should refuse a run that already exists and leave it alone", async () => {
    const { projectDir } = await createPaths()
    await createRun(projectDir, { ...NEW_RUN, progress: PROGRESS })

    const result = await createRun(projectDir, { ...NEW_RUN, progress: { stages: [] } })
    if (!isErr(result)) throw new Error("the run was created again")

    expect(messageChain(result)).toBe("'one' already exists, use another name")
    expect(await loadProgress(projectDir)).toStrictEqual(PROGRESS)
  })

  it("should create only one of two runs that take the same name at the same time", async () => {
    const { projectDir } = await createPaths()
    const newRun = { ...NEW_RUN, progress: PROGRESS }
    const results = await Promise.all([createRun(projectDir, newRun), createRun(projectDir, newRun)])

    expect(results.filter((result) => isErr(result))).toHaveLength(1)
  })

  it("should refuse an invalid name", async () => {
    const { projectDir } = await createPaths()
    const result = await createRun(projectDir, { ...NEW_RUN, name: "../one", progress: PROGRESS })

    expect(isErr(result)).toBe(true)
    expect(await readdir(projectDir)).toStrictEqual([])
  })
})

describe("checkRunName", () => {
  it.each(["command-output", "command_output", "ENG-761", "2", "-a", "a--b"])("should accept '%s'", (name) => {
    expect(checkRunName(name)).toBeUndefined()
  })

  it.each(["", "..", "../output", "a/b", "a.b", "a b", "caf\u00E9"])("should refuse '%s'", (name) => {
    expect(isErr(checkRunName(name))).toBe(true)
  })
})

describe("saveProgress", () => {
  it("should replace what's saved", async () => {
    const { projectDir, runDir } = await createPaths()
    await createRun(projectDir, { ...NEW_RUN, progress: PROGRESS })

    const newProgress = { workflow: "research", progress: { stages: [PLAN] } }

    expect(await saveProgress(runDir, newProgress)).toBeUndefined()
    expect(await loadRun(projectDir, "one")).toMatchObject(newProgress)
  })
})

describe("loadRun", () => {
  const item = { title: "Output", stages: [], titel: "" }

  it.each([
    [
      "an unknown field in an item",
      { workflow: "feature", stages: [PLAN, { forEach: "piece", items: [item] }] },
      "stages[1].items[0].titel must be removed",
    ],
    [
      "an unknown field next to the workflow",
      { workflow: "feature", stages: [PLAN], worflow: "" },
      "worflow must be removed",
    ],
    ["a missing workflow", { stages: [PLAN] }, "workflow must be a string (was missing)"],
  ])("should refuse %s and name it", async (_case, file, reason) => {
    const { projectDir, progressPath } = await createPaths()
    await bun.write(progressPath, JSON.stringify(file))

    const progress = await loadProgress(projectDir)
    if (!isErr(progress)) throw new Error("the progress was accepted")

    expect(messageChain(progress)).toStartWith(`failed to validate the progress at '${progressPath}' -> `)
    expect(messageChain(progress)).toContain(reason)
  })
})
