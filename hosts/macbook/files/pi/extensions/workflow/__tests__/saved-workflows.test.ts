import { describe, expect, it } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import bun, { $ } from "bun"
import { isErr } from "ts-explicit-errors"

import { createWorkflow, toWorkflowName } from "#hosts/macbook/files/pi/extensions/workflow/saved-workflows.ts"

describe("createWorkflow", () => {
  it("should keep the workflow folder out of git", async () => {
    const projectDir = await mkdtemp(path.join(tmpdir(), "saved-workflows-"))
    await createWorkflow(projectDir, "command-output")
    await bun.write(path.join(projectDir, ".workflow/command-output/plan.md"), "The plan.")
    await bun.write(path.join(projectDir, "index.ts"), "")
    await $`git init --quiet`.cwd(projectDir)

    // Leave out the user's own ignore file, so only the one in `.workflow` counts.
    const git = $`git -c core.excludesFile=/dev/null status --porcelain --untracked-files=all`
    const status = await git.cwd(projectDir).text()
    await rm(projectDir, { recursive: true })

    expect(status).toBe("?? index.ts\n")
  })
})

describe("toWorkflowName", () => {
  it.each([
    ["command-output", "command-output"],
    ["  Command   Output ", "command-output"],
    ["ENG-761", "eng-761"],
  ])("should turn '%s' into '%s'", (input, name) => {
    expect(toWorkflowName(input)).toBe(name)
  })

  it.each(["", "..", "../output", "a/b", "a.b", "-a", "a-", "a--b", "caf\u00E9"])("should refuse '%s'", (input) => {
    expect(isErr(toWorkflowName(input))).toBe(true)
  })
})
