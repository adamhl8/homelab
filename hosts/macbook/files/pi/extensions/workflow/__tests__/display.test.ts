import { describe, it } from "bun:test"

import { createProject, NEW_STAGES } from "#hosts/macbook/files/pi/extensions/__tests__/create-project.ts"

const PLAN_LINE = "one  ● Plan  ○ piece  ○ Final review"
const UNNAMED_LINE = "feature (no name yet)  ● Plan  ○ piece  ○ Final review"
const FINAL_REVIEW_LINE = "one  ✓ Plan  – piece  ● Final review"

const call = (options: object) => ({ name: "workflow", arguments: options })

describe("createDisplay", () => {
  it("should show the run until the user stops it", async () => {
    const { open } = await createProject()
    await using pi = await open()

    pi.send("/workflow start feature one")
    await pi.waitFor(PLAN_LINE)
    pi.send("/workflow stop")
    await pi.waitUntilGone(PLAN_LINE)
  })

  it("should follow the agent to another stage, and go away when it finishes the run", async () => {
    const { open } = await createProject()
    await using pi = await open({
      replies: [[call({ action: "go", stage: "Final review" })], [], [call({ action: "finish", folder: "keep" })]],
    })

    pi.send("/workflow start feature one")
    await pi.waitFor(PLAN_LINE)
    pi.send("Go on")
    await pi.waitFor(FINAL_REVIEW_LINE)
    pi.send("Finish it")
    await pi.waitUntilGone(FINAL_REVIEW_LINE)
  })

  it("should show the run again after a restart", async () => {
    const { open, createSession } = await createProject()
    const { sessionFile } = createSession()
    {
      await using pi = await open({ sessionFile })
      pi.send("/workflow start feature one")
      await pi.waitFor(PLAN_LINE)
    }

    await using pi = await open({ sessionFile })
    await pi.waitFor(PLAN_LINE)
  })

  it("should show a run without a name, and show it again after a restart", async () => {
    const { open, createSession } = await createProject()
    const { sessionFile } = createSession()
    {
      await using pi = await open({ sessionFile })
      pi.send("/workflow start feature")
      await pi.waitFor(UNNAMED_LINE)
    }

    await using pi = await open({ sessionFile })
    await pi.waitFor(UNNAMED_LINE)
  })

  it("should show the run's name once the agent has named it", async () => {
    const { open } = await createProject()
    await using pi = await open({ replies: [[call({ action: "name", name: "one" })]] })

    pi.send("/workflow start feature")
    await pi.waitFor(UNNAMED_LINE)
    pi.send("Hi")
    await pi.waitUntilGone(UNNAMED_LINE)
    await pi.waitFor(PLAN_LINE)
  })

  it("should follow the user to another part of the session", async () => {
    const { open, createSession } = await createProject()
    const { sessionFile } = createSession()
    await using pi = await open({ sessionFile })

    pi.send("/workflow start feature one")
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

    pi.send("/workflow start feature one")
    await pi.waitFor(PLAN_LINE)
    await writeProgress("one", [
      { name: "Plan", done: true, current: false },
      { name: "Build", done: false, current: true },
    ])
    pi.send("Hi")
    await pi.waitFor("one  ✓ Plan  ● Build")
    resolve([])
  })

  it("should say why the run can't be loaded", async () => {
    const { open, writeProgress } = await createProject()
    await using pi = await open()

    pi.send("/workflow start feature one")
    await pi.waitFor(PLAN_LINE)
    await writeProgress("one", [...NEW_STAGES, { name: "Broken" }])
    pi.send("Hi")
    await pi.waitFor("Failed to load the run 'one' -> failed to validate the progress")
    await pi.waitFor("stages[3].done")
  })
})
