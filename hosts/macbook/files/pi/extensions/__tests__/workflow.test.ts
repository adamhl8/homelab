import { describe, expect, it } from "bun:test"
import { rm } from "node:fs/promises"
import path from "node:path"

import type { ExtensionAPI, RegisteredCommand } from "@earendil-works/pi-coding-agent"

import { createProject, NEW_STAGES } from "#hosts/macbook/files/pi/extensions/__tests__/create-project.ts"
import { registerWorkflowCommand } from "#hosts/macbook/files/pi/extensions/workflow/command.ts"

const USAGE = "info: Use /workflow start <name>, /workflow resume [name], or /workflow stop."
const MISSING_INSTRUCTIONS =
  "warning: Pi doesn't have these skills and prompts from workflow.json: brainstorming (Plan), /cleanup-comments (Comments)"

const FINISHED_STAGES = [{ name: "Plan", done: true, current: false }]
const BROKEN_STAGES = [{ name: "Plan", done: "no", current: true }]
const BROKEN_REASON = "stages[0].done must be boolean or stages[0].forEach must be a string"

const BUILDING_STAGES = [
  ...FINISHED_STAGES,
  {
    forEach: "piece",
    items: [
      { title: "One", stages: FINISHED_STAGES },
      {
        title: "Two",
        stages: [
          {
            forEach: "sub-piece",
            items: [{ title: "First", stages: [{ name: "Build", done: false, current: true }] }],
          },
        ],
      },
    ],
  },
]

describe("/workflow start", () => {
  it("should create the workflow", async () => {
    const { run, getProgressFile } = await createProject()

    expect(await run(["/workflow start Command output"])).toStrictEqual(["info: Started command-output."])
    expect(await getProgressFile("command-output").json()).toStrictEqual({ stages: NEW_STAGES })
  })

  it("should refuse a name that can't be a folder", async () => {
    const { run } = await createProject()

    expect(await run(["/workflow start ../output"])).toStrictEqual([
      "error: A workflow's name can only have letters, numbers, and single dashes between them",
    ])
  })

  it("should refuse a name that's taken", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("one", NEW_STAGES)

    expect(await run(["/workflow start one"])).toStrictEqual([
      "error: 'one' already exists, use another name or /workflow resume one",
    ])
  })

  it("should warn about skills and prompts that Pi doesn't have", async () => {
    const { run, removeInstructions } = await createProject()
    await removeInstructions()

    expect(await run(["/workflow start one"])).toStrictEqual([MISSING_INSTRUCTIONS, "info: Started one."])
  })
})

describe("/workflow resume", () => {
  it("should pick up the only unfinished workflow", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("finished", FINISHED_STAGES)
    await writeProgress("one", BUILDING_STAGES)

    expect(await run(["/workflow resume", "/workflow stop"])).toStrictEqual([
      "info: Resumed one at 2a Build.",
      "info: Stopped one.",
    ])
  })

  it("should ask which one when there are several", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("two", BUILDING_STAGES)
    await writeProgress("one", NEW_STAGES)

    expect(await run(["/workflow resume", "/workflow stop"], { choice: "two (2a Build)" })).toStrictEqual([
      "Which workflow? one (Plan) | two (2a Build)",
      "info: Resumed two at 2a Build.",
      "info: Stopped two.",
    ])
  })

  it("should change nothing when the list is dismissed", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("one", NEW_STAGES)
    await writeProgress("two", NEW_STAGES)

    expect(await run(["/workflow resume", "/workflow stop"])).toStrictEqual([
      "Which workflow? one (Plan) | two (Plan)",
      "info: This session isn't on a workflow.",
    ])
  })

  it("should warn about a broken workflow and still offer the others", async () => {
    const { run, cwd, writeProgress } = await createProject()
    await writeProgress("broken", BROKEN_STAGES)
    await writeProgress("one", NEW_STAGES)
    const brokenPath = path.join(cwd, ".workflow/broken/progress.json")

    expect(await run(["/workflow resume"])).toStrictEqual([
      `warning: Failed to validate the progress at '${brokenPath}' -> ${BROKEN_REASON}`,
      "info: Resumed one at Plan.",
    ])
  })

  it("should only say what's wrong when no workflow can be loaded", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("broken", BROKEN_STAGES)
    const [warning, ...rest] = await run(["/workflow resume"])

    expect(warning).toStartWith("warning: Failed to validate the progress at ")
    expect(rest).toStrictEqual([])
  })

  it("should pick up the workflow that's named", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("one", NEW_STAGES)
    await writeProgress("command-output", NEW_STAGES)

    expect(await run(["/workflow resume Command output", "/workflow stop"])).toStrictEqual([
      "info: Resumed command-output at Plan.",
      "info: Stopped command-output.",
    ])
  })

  it("should refuse a name that can't be resumed", async () => {
    const { run, cwd, writeProgress } = await createProject()
    await writeProgress("one", NEW_STAGES)
    await writeProgress("finished", FINISHED_STAGES)
    await writeProgress("broken", BROKEN_STAGES)
    const brokenPath = path.join(cwd, ".workflow/broken/progress.json")
    const commands = ["/workflow resume two", "/workflow resume finished", "/workflow resume broken", "/workflow stop"]

    expect(await run(commands)).toStrictEqual([
      "error: There's no workflow named 'two' here",
      "error: 'finished' is already finished",
      `error: Failed to validate the progress at '${brokenPath}' -> ${BROKEN_REASON}`,
      "info: This session isn't on a workflow.",
    ])
  })

  it("should warn about skills and prompts that Pi doesn't have", async () => {
    const { run, writeProgress, removeInstructions } = await createProject()
    await writeProgress("one", NEW_STAGES)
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

  it("should stop a workflow that can't be loaded", async () => {
    const { run, writeProgress, createSession } = await createProject()
    const { sessionFile } = createSession()
    await run(["/workflow start one"], { sessionFile })
    await writeProgress("one", BROKEN_STAGES)

    expect(await run(["/workflow stop", "/tools"], { sessionFile })).toStrictEqual([
      "info: Stopped the workflow.",
      "info: no workflow tool",
    ])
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

    expect(await run(["/workflow", "/workflow start", "/workflow constructor"])).toStrictEqual([USAGE, USAGE, USAGE])
  })
})

/** Registers the command with a stand-in for Pi, because only its terminal interface asks for completions. */
const complete = async (prefix: string) => {
  const commands: Pick<RegisteredCommand, "getArgumentCompletions">[] = []
  const pi = {
    registerCommand: (_name: string, command: Pick<RegisteredCommand, "getArgumentCompletions">) =>
      commands.push(command),
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion - The stand-in has only what registering a command uses
  registerWorkflowCommand(pi as unknown as ExtensionAPI, async () => {
    await Promise.resolve()
  })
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
