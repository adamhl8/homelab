import { describe, it } from "bun:test"

import { createProject, NEW_STAGES } from "#hosts/macbook/files/pi/extensions/__tests__/create-project.ts"

const PLAN_LINE = "one  ● Plan  no piece yet  ○ Final review"
const FINAL_REVIEW_LINE = "one  ✓ Plan  no piece yet  ● Final review"

const call = (options: object) => ({ name: "workflow", arguments: options })

describe("showWorkflow", () => {
  it("should show the workflow until the user stops it", async () => {
    const { open } = await createProject()
    await using pi = await open()

    pi.send("/workflow start one")
    await pi.waitFor(PLAN_LINE)
    pi.send("/workflow stop")
    await pi.waitUntilGone(PLAN_LINE)
  })

  it("should follow the agent to another stage, and go away when it finishes the workflow", async () => {
    const { open } = await createProject()
    await using pi = await open({
      replies: [[call({ action: "go", stage: "Final review" })], [], [call({ action: "finish" })]],
    })

    pi.send("/workflow start one")
    await pi.waitFor(PLAN_LINE)
    pi.send("Go on")
    await pi.waitFor(FINAL_REVIEW_LINE)
    pi.send("Finish it")
    await pi.waitUntilGone(FINAL_REVIEW_LINE)
  })

  it("should show the workflow again after a restart", async () => {
    const { open, createSession } = await createProject()
    const { sessionFile } = createSession()
    {
      await using pi = await open({ sessionFile })
      pi.send("/workflow start one")
      await pi.waitFor(PLAN_LINE)
    }

    await using pi = await open({ sessionFile })
    await pi.waitFor(PLAN_LINE)
  })

  it("should follow the user to another part of the session", async () => {
    const { open, createSession } = await createProject()
    const { sessionFile } = createSession()
    await using pi = await open({ sessionFile })

    pi.send("/workflow start one")
    await pi.waitFor(PLAN_LINE)
    pi.send("/workflow stop")
    await pi.waitUntilGone(PLAN_LINE)
    pi.send("/go-back-to-start")
    await pi.waitFor(PLAN_LINE)
  })

  it("should show another session's change before the next reply", async () => {
    const { open, writeProgress } = await createProject()
    const { promise, resolve } = Promise.withResolvers<[]>()
    await using pi = await open({ replies: [async () => promise] })

    pi.send("/workflow start one")
    await pi.waitFor(PLAN_LINE)
    await writeProgress("one", [
      { name: "Plan", done: true, current: false },
      { name: "Build", done: false, current: true },
    ])
    pi.send("Hi")
    await pi.waitFor("one  ✓ Plan  ● Build")
    resolve([])
  })

  it("should say why the workflow can't be loaded", async () => {
    const { open, writeProgress } = await createProject()
    await using pi = await open()

    pi.send("/workflow start one")
    await pi.waitFor(PLAN_LINE)
    await writeProgress("one", [...NEW_STAGES, { name: "Broken" }])
    pi.send("Hi")
    await pi.waitFor("Failed to load the workflow 'one' -> failed to validate the progress")
    await pi.waitFor("stages[3].done")
  })
})
