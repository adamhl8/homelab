import { afterAll, beforeAll, describe, expect, it } from "bun:test"
import { mkdtemp, realpath, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import type { ExtensionAPI, RegisteredCommand } from "@earendil-works/pi-coding-agent"
import { SessionManager } from "@earendil-works/pi-coding-agent"
import bun from "bun"

import { runPi } from "#hosts/macbook/files/pi/extensions/__tests__/run-pi.ts"
import workflowExtension from "#hosts/macbook/files/pi/extensions/workflow.ts"

const EXTENSION_PATH = path.join(import.meta.dir, "../workflow.ts")
const CONFIG_PATH = path.join(import.meta.dir, "../workflow/__tests__/fixtures/workflow.json")
const USAGE = "info: Use /workflow start <name>, /workflow resume [name], or /workflow stop."
const MISSING_INSTRUCTIONS =
  "warning: Pi doesn't have these skills and prompts from workflow.json: brainstorming (Plan), /cleanup-comments (Comments)"
const NEW_WORKFLOW = { done: false, stages: {}, items: {} }

let tempDir: string

beforeAll(async () => {
  // Resolve the path, because Pi shows the real one and macOS links its temp folder.
  const realTmpDir = await realpath(tmpdir())
  tempDir = await mkdtemp(path.join(realTmpDir, "workflow-"))
})

afterAll(async () => {
  await rm(tempDir, { recursive: true })
})

/** Gives each test a project and a Pi folder of its own, because the tests run at the same time. */
const createProject = async () => {
  const dir = path.join(tempDir, bun.randomUUIDv7())
  const agentDir = path.join(dir, "agent")
  const cwd = path.join(dir, "project")
  const configPath = path.join(agentDir, "workflow.json")
  await bun.write(configPath, bun.file(CONFIG_PATH))
  await bun.write(path.join(agentDir, "prompts/cleanup-comments.md"), "Clean up the comments.")
  await bun.write(
    path.join(agentDir, "skills/brainstorming/SKILL.md"),
    "---\nname: brainstorming\ndescription: Explore ideas.\n---\nExplore ideas.",
  )
  await bun.write(path.join(cwd, "index.ts"), "")

  const getProgressFile = (name: string) => bun.file(path.join(cwd, ".workflow", name, "progress.json"))
  return {
    cwd,
    configPath,
    getProgressFile,
    removeInstructions: async () => {
      await rm(path.join(agentDir, "skills"), { recursive: true })
      await rm(path.join(agentDir, "prompts"), { recursive: true })
    },
    /** Creates a saved session with a message in it, because Pi doesn't save one without any. */
    createSession: () => {
      const session = SessionManager.create(cwd, path.join(agentDir, "sessions"))
      const messageId = session.appendMessage({ role: "user", content: "Hi", timestamp: 0 })
      return { messageId, sessionFile: session.getSessionFile() ?? "" }
    },
    writeProgress: async (name: string, progress: object) =>
      getProgressFile(name).write(JSON.stringify({ ...NEW_WORKFLOW, ...progress })),
    run: async (commands: string[], options: { choice?: string; sessionFile?: string } = {}) =>
      runPi(commands, { extensionPath: EXTENSION_PATH, agentDir, cwd, ...options }),
  }
}

describe("/workflow start", () => {
  it("should create the workflow and name its first stage", async () => {
    const { run, getProgressFile } = await createProject()

    expect(await run(["/workflow start Command output"])).toStrictEqual([
      "info: Started command-output. The first stage is Plan.",
    ])
    expect(await getProgressFile("command-output").json()).toStrictEqual(NEW_WORKFLOW)
  })

  it("should refuse a name that can't be a folder", async () => {
    const { run } = await createProject()

    expect(await run(["/workflow start ../output"])).toStrictEqual([
      "error: A workflow's name can only have letters, numbers, and single dashes between them",
    ])
  })

  it("should refuse a name that's taken and point to resume when it's unfinished", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("one", { stages: { Plan: "done" } })
    await writeProgress("two", { done: true })

    expect(await run(["/workflow start one", "/workflow start two"])).toStrictEqual([
      "error: 'one' already exists, use /workflow resume one to pick it up",
      "error: 'two' already exists and is finished, use another name",
    ])
  })

  it("should say what's wrong with a workflow that has the name but can't be loaded", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("broken", { done: "no" })
    const [error] = await run(["/workflow start broken"])

    expect(error).toStartWith(
      "error: Failed to load 'broken', which already exists -> failed to validate the progress at ",
    )
    expect(error).toEndWith("done must be boolean")
  })

  it("should warn about skills and prompts that Pi doesn't have", async () => {
    const { run, removeInstructions } = await createProject()
    await removeInstructions()

    expect(await run(["/workflow start one"])).toStrictEqual([
      MISSING_INSTRUCTIONS,
      "info: Started one. The first stage is Plan.",
    ])
  })
})

describe("/workflow resume", () => {
  const pieces = [
    { ...NEW_WORKFLOW, title: "One", done: true },
    { ...NEW_WORKFLOW, title: "Two", items: { "sub-piece": [{ ...NEW_WORKFLOW, title: "First" }] } },
  ]

  it("should pick up the only unfinished workflow", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("finished", { done: true })
    await writeProgress("one", { stages: { Plan: "done" }, items: { piece: pieces } })

    expect(await run(["/workflow resume", "/workflow stop"])).toStrictEqual([
      "info: Resumed one at 2a Build.",
      "info: Stopped one.",
    ])
  })

  it("should ask which one when there are several", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("two", { stages: { Plan: "done" }, items: { piece: pieces } })
    await writeProgress("one", {})

    expect(await run(["/workflow resume", "/workflow stop"], { choice: "two (2a Build)" })).toStrictEqual([
      "Which workflow? one (Plan) | two (2a Build)",
      "info: Resumed two at 2a Build.",
      "info: Stopped two.",
    ])
  })

  it("should change nothing when the list is dismissed", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("one", {})
    await writeProgress("two", {})

    expect(await run(["/workflow resume", "/workflow stop"])).toStrictEqual([
      "Which workflow? one (Plan) | two (Plan)",
      "info: This session isn't on a workflow.",
    ])
  })

  it("should warn about a broken workflow and still offer the others", async () => {
    const { run, cwd, writeProgress } = await createProject()
    await writeProgress("broken", { done: "no" })
    await writeProgress("one", {})
    const brokenPath = path.join(cwd, ".workflow/broken/progress.json")

    expect(await run(["/workflow resume"])).toStrictEqual([
      `warning: Failed to validate the progress at '${brokenPath}' -> done must be boolean`,
      "info: Resumed one at Plan.",
    ])
  })

  it("should only say what's wrong when no workflow can be loaded", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("broken", { done: "no" })
    const [warning, ...rest] = await run(["/workflow resume"])

    expect(warning).toStartWith("warning: Failed to validate the progress at ")
    expect(rest).toStrictEqual([])
  })

  it("should pick up the workflow that's named", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("one", {})
    await writeProgress("command-output", {})

    expect(await run(["/workflow resume Command output", "/workflow stop"])).toStrictEqual([
      "info: Resumed command-output at Plan.",
      "info: Stopped command-output.",
    ])
  })

  it("should refuse a name that can't be resumed", async () => {
    const { run, cwd, writeProgress } = await createProject()
    await writeProgress("one", {})
    await writeProgress("finished", { done: true })
    await writeProgress("broken", { done: "no" })
    const brokenPath = path.join(cwd, ".workflow/broken/progress.json")
    const commands = ["/workflow resume two", "/workflow resume finished", "/workflow resume broken", "/workflow stop"]

    expect(await run(commands)).toStrictEqual([
      "error: There's no workflow named 'two' here",
      "error: 'finished' is already finished",
      `error: Failed to validate the progress at '${brokenPath}' -> done must be boolean`,
      "info: This session isn't on a workflow.",
    ])
  })

  it("should warn about skills and prompts that Pi doesn't have", async () => {
    const { run, writeProgress, removeInstructions } = await createProject()
    await writeProgress("one", {})
    await removeInstructions()

    expect(await run(["/workflow resume"])).toStrictEqual([MISSING_INSTRUCTIONS, "info: Resumed one at Plan."])
  })

  it("should say so when nothing is unfinished", async () => {
    const { run } = await createProject()

    expect(await run(["/workflow resume"])).toStrictEqual([
      "info: There's no unfinished workflow here. Use /workflow start <name> to start one.",
    ])
  })
})

describe("/workflow", () => {
  it("should remember the workflow after Pi restarts, until it's stopped", async () => {
    const { run, createSession } = await createProject()
    const { sessionFile } = createSession()

    expect(await run(["/workflow start one"], { sessionFile })).toHaveLength(1)
    expect(await run(["/workflow stop"], { sessionFile })).toStrictEqual(["info: Stopped one."])
    expect(await run(["/workflow stop"], { sessionFile })).toStrictEqual(["info: This session isn't on a workflow."])
  })

  it("should not be on a workflow that was started on another branch of the session", async () => {
    const { run, createSession } = await createProject()
    const { messageId, sessionFile } = createSession()
    await run(["/workflow start one"], { sessionFile })
    const session = SessionManager.open(sessionFile)
    session.branch(messageId)
    session.appendMessage({ role: "user", content: "Try something else", timestamp: 0 })

    expect(await run(["/workflow stop"], { sessionFile })).toStrictEqual(["info: This session isn't on a workflow."])
  })

  it("should show what's wrong with the config, and still stop", async () => {
    const { run, configPath } = await createProject()
    await rm(configPath)
    const [startError, resumeError, ...rest] = await run(["/workflow start one", "/workflow resume", "/workflow stop"])

    expect(startError).toStartWith(`error: Failed to read the workflow config at '${configPath}'`)
    expect(resumeError).toBe(startError ?? "")
    expect(rest).toStrictEqual(["info: This session isn't on a workflow."])
  })

  it("should show how to use it for anything else", async () => {
    const { run } = await createProject()

    expect(await run(["/workflow", "/workflow start", "/workflow skip", "/workflow constructor"])).toStrictEqual([
      USAGE,
      USAGE,
      USAGE,
      USAGE,
    ])
  })
})

/** Registers the command with a stand-in for Pi, because only its terminal interface asks for completions. */
const complete = async (prefix: string) => {
  const commands: Pick<RegisteredCommand, "getArgumentCompletions">[] = []
  const pi = {
    registerCommand: (_name: string, command: Pick<RegisteredCommand, "getArgumentCompletions">) =>
      commands.push(command),
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion - The stand-in has only what the extension uses
  workflowExtension(pi as unknown as ExtensionAPI)
  const completions = await commands[0]?.getArgumentCompletions?.(prefix)
  return completions?.map(({ value }) => value)
}

describe("/workflow completions", () => {
  it.each([
    ["", ["start", "resume", "stop"]],
    ["st", ["start", "stop"]],
    ["r", ["resume"]],
    ["start one", []],
  ])("should complete '%s'", async (prefix, expected) => {
    expect(await complete(prefix)).toStrictEqual(expected)
  })

  it("should not offer a word that's already complete, because Enter would pick it instead of running", async () => {
    expect(await complete("stop")).toStrictEqual([])
  })
})
