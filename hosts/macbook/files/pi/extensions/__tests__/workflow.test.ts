import { describe, expect, it } from "bun:test"
import { readdir, rm } from "node:fs/promises"
import path from "node:path"

import bun, { stripANSI } from "bun"

import { createProject, NEW_STAGES } from "#hosts/macbook/files/pi/extensions/__tests__/create-project.ts"
import type { openPi } from "#hosts/macbook/files/pi/extensions/__tests__/open-pi.ts"

const USAGE = "info: Use /workflow start [workflow] [name], /workflow resume [name], or /workflow stop."
const MISSING_INSTRUCTIONS =
  "warning: Pi doesn't have these skills and prompts from feature.yaml: brainstorming (Plan), /cleanup-comments (Comments)"

const INVALID_NAME =
  "error: A run's name has to be one word, with only letters, numbers, dashes, and underscores, like 'csv-export'"

const NOT_ON_A_RUN = "info: This session isn't on a workflow run."
const STARTED_FEATURE = "info: Started feature. The run doesn't have a name yet."
const STOPPED_FEATURE = "info: Stopped feature. The run had no name, so there's nothing to resume."
const STARTED_RESEARCH = "info: Started research. The run doesn't have a name yet."

const READ = { name: "Read", prompt: "Read about it." }
const READING_STAGES = [{ name: "Read", done: false, current: true }]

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
  it("should create the run with its name as typed", async () => {
    const { run, cwd, getProgressFile } = await createProject()

    expect(await run(["/workflow start feature Command_output"])).toStrictEqual(["info: Started Command_output."])
    expect(await readdir(path.join(cwd, ".workflow"))).toContain("Command_output")
    expect(await getProgressFile("Command_output").json()).toStrictEqual({ workflow: "feature", stages: NEW_STAGES })
  })

  it("should follow the workflow that's named, whatever its case", async () => {
    const { run, writeConfig, getProgressFile } = await createProject()
    await writeConfig([READ], { workflow: "research" })
    await run(["/workflow start Feature one", "/workflow start research two"])

    expect(await getProgressFile("one").json()).toStrictEqual({ workflow: "feature", stages: NEW_STAGES })
    expect(await getProgressFile("two").json()).toStrictEqual({ workflow: "research", stages: READING_STAGES })
  })

  it("should list the workflows when there's none with that name", async () => {
    const { run, writeConfig } = await createProject()
    await writeConfig([READ], { workflow: "research" })
    const refusal = "error: There's no workflow named 'csv-export', use one of these: feature, research"
    const commands = ["/workflow start csv-export", "/workflow start csv-export one", "/workflow stop"]

    expect(await run(commands)).toStrictEqual([refusal, refusal, NOT_ON_A_RUN])
  })

  it("should leave out files in subfolders and names that can't be typed as one word", async () => {
    const { run, configPath, writeConfig } = await createProject()
    await writeConfig([READ], { workflow: "feature/notes" })
    await writeConfig([READ], { workflow: "my flow" })
    await bun.write(path.join(path.dirname(configPath), "Loud.YAML"), bun.file(configPath))

    expect(await run(["/workflow start my flow"])).toStrictEqual([
      "error: There's no workflow named 'my', use one of these: feature",
    ])
  })

  it("should say where to put a workflow when there are none", async () => {
    const { run, configPath } = await createProject()
    await rm(configPath)
    const refusal = `error: There are no workflows, add one as a .yaml file in '${path.dirname(configPath)}'`

    expect(await run(["/workflow start", "/workflow start feature one"])).toStrictEqual([refusal, refusal])
  })

  it("should not need the other workflows to work", async () => {
    const { run, writeConfig } = await createProject()
    await writeConfig([], { workflow: "research" })

    expect(await run(["/workflow start feature one", "/workflow stop", "/workflow resume one"])).toStrictEqual([
      "info: Started one.",
      "info: Stopped one.",
      "info: Resumed one at Plan.",
    ])
  })

  it("should refuse an invalid name", async () => {
    const { run } = await createProject()
    const commands = ["/workflow start feature ../output", "/workflow start feature Command output", "/workflow stop"]

    expect(await run(commands)).toStrictEqual([INVALID_NAME, INVALID_NAME, NOT_ON_A_RUN])
  })

  it("should refuse a name that's taken, whatever its case", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("one", NEW_STAGES)
    const taken = "error: 'one' already exists, use another name"

    expect(await run(["/workflow start feature one", "/workflow start feature ONE"])).toStrictEqual([taken, taken])
  })

  it("should warn about skills and prompts that Pi doesn't have", async () => {
    const { run, writeConfig, removeInstructions } = await createProject()
    await writeConfig([{ name: "Read", use: ["brainstorming"] }], { workflow: "research" })
    await removeInstructions()
    const commands = ["/workflow start feature one", "/workflow start feature", "/workflow start research two"]

    expect(await run(commands)).toStrictEqual([
      MISSING_INSTRUCTIONS,
      "info: Started one.",
      MISSING_INSTRUCTIONS,
      STARTED_FEATURE,
      "warning: Pi doesn't have these skills and prompts from research.yaml: brainstorming (Read)",
      "info: Started two.",
    ])
  })
})

describe("/workflow start without a name", () => {
  it("should start a run that's only in the session", async () => {
    const { run, cwd } = await createProject()

    expect(await run(["/workflow start feature", "/tools", "/workflow stop", "/workflow stop"])).toStrictEqual([
      STARTED_FEATURE,
      "info: has the workflow tool",
      STOPPED_FEATURE,
      NOT_ON_A_RUN,
    ])
    expect(await readdir(cwd)).toStrictEqual(["index.ts"])
  })

  it("should use the only workflow when none is named", async () => {
    const { run } = await createProject()

    expect(await run(["/workflow start"])).toStrictEqual([STARTED_FEATURE])
  })

  it("should ask which workflow when there are several", async () => {
    const { run, writeConfig } = await createProject()
    await writeConfig([READ], { workflow: "research" })

    expect(await run(["/workflow start"], { choice: "research" })).toStrictEqual([
      "Which workflow? feature | research",
      STARTED_RESEARCH,
    ])
  })

  it("should change nothing when the list is dismissed", async () => {
    const { run, writeConfig } = await createProject()
    await writeConfig([READ], { workflow: "research" })

    expect(await run(["/workflow start", "/workflow stop"])).toStrictEqual([
      "Which workflow? feature | research",
      NOT_ON_A_RUN,
    ])
  })

  it("should refuse a second one of the same workflow, but not another workflow or a name", async () => {
    const { run, writeConfig, getProgressFile } = await createProject()
    await writeConfig([READ], { workflow: "research" })
    const commands = [
      "/workflow start feature",
      "/workflow start Feature",
      "/workflow start research",
      "/workflow start feature",
      "/workflow start feature one",
    ]

    expect(await run(commands)).toStrictEqual([
      STARTED_FEATURE,
      "error: This session is already on a run of 'feature' without a name, use /workflow start feature <name> to name it",
      STARTED_RESEARCH,
      STARTED_FEATURE,
      "info: Started one.",
    ])
    expect(await getProgressFile("one").json()).toStrictEqual({ workflow: "feature", stages: NEW_STAGES })
  })

  it("should work from a run of the same workflow that has a name", async () => {
    const { run } = await createProject()

    expect(await run(["/workflow start feature one", "/workflow start feature", "/workflow stop"])).toStrictEqual([
      "info: Started one.",
      STARTED_FEATURE,
      STOPPED_FEATURE,
    ])
  })

  it("should work from a run that can't be loaded", async () => {
    const { run, writeProgress, createSession } = await createProject()
    const { sessionFile } = createSession()
    await run(["/workflow start feature one"], { sessionFile })
    await writeProgress("one", BROKEN_STAGES)

    expect(await run(["/workflow start feature"], { sessionFile })).toStrictEqual([STARTED_FEATURE])
  })

  it("should remember the run after Pi restarts", async () => {
    const { run, createSession } = await createProject()
    const { sessionFile } = createSession()
    await run(["/workflow start feature"], { sessionFile })

    expect(await run(["/tools", "/workflow stop"], { sessionFile })).toStrictEqual([
      "info: has the workflow tool",
      STOPPED_FEATURE,
    ])
  })

  it("should still stop the run when its workflow is gone", async () => {
    const { run, writeConfig, configPath, createSession } = await createProject()
    await writeConfig([READ], { workflow: "research" })
    const { sessionFile } = createSession()
    await run(["/workflow start research"], { sessionFile })
    await rm(path.join(path.dirname(configPath), "research.yaml"))

    expect(await run(["/tools", "/workflow stop", "/workflow stop"], { sessionFile })).toStrictEqual([
      "info: has the workflow tool",
      "info: Stopped the run.",
      NOT_ON_A_RUN,
    ])
  })
})

describe("/workflow resume", () => {
  it("should pick up the only unfinished run", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("finished", FINISHED_STAGES)
    await writeProgress("one", BUILDING_STAGES)

    expect(await run(["/workflow resume", "/workflow stop"])).toStrictEqual([
      "info: Resumed one at 2a Build.",
      "info: Stopped one.",
    ])
  })

  it("should ask which one when there are several", async () => {
    const { run, writeConfig, writeProgress } = await createProject()
    await writeConfig([READ], { workflow: "research" })
    await writeProgress("two", BUILDING_STAGES, "research")
    await writeProgress("one", NEW_STAGES)

    expect(await run(["/workflow resume", "/workflow stop"], { choice: "two (research, 2a Build)" })).toStrictEqual([
      "Which run? one (feature, Plan) | two (research, 2a Build)",
      "info: Resumed two at 2a Build.",
      "info: Stopped two.",
    ])
  })

  it("should change nothing when the list is dismissed", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("one", NEW_STAGES)
    await writeProgress("two", NEW_STAGES)

    expect(await run(["/workflow resume", "/workflow stop"])).toStrictEqual([
      "Which run? one (feature, Plan) | two (feature, Plan)",
      NOT_ON_A_RUN,
    ])
  })

  it("should warn about a broken run and still offer the others", async () => {
    const { run, cwd, writeProgress } = await createProject()
    await writeProgress("broken", BROKEN_STAGES)
    await writeProgress("one", NEW_STAGES)
    const brokenPath = path.join(cwd, ".workflow/broken/progress.json")

    expect(await run(["/workflow resume"])).toStrictEqual([
      `warning: Failed to validate the progress at '${brokenPath}' -> ${BROKEN_REASON}`,
      "info: Resumed one at Plan.",
    ])
  })

  it("should only say what's wrong when no run can be loaded", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("broken", BROKEN_STAGES)
    const [warning, ...rest] = await run(["/workflow resume"])

    expect(warning).toStartWith("warning: Failed to validate the progress at ")
    expect(rest).toStrictEqual([])
  })

  it("should leave out folders whose name can't be typed as one word", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("my run", NEW_STAGES)
    await writeProgress("one", NEW_STAGES)

    expect(await run(["/workflow resume"])).toStrictEqual(["info: Resumed one at Plan."])
  })

  it("should pick up the run that's named, whatever its case", async () => {
    const { run, writeProgress } = await createProject()
    await writeProgress("one", NEW_STAGES)
    await writeProgress("Command_output", NEW_STAGES)

    expect(await run(["/workflow resume command_output", "/workflow stop"])).toStrictEqual([
      "info: Resumed Command_output at Plan.",
      "info: Stopped Command_output.",
    ])
  })

  it("should refuse a name that can't be resumed", async () => {
    const { run, cwd, writeProgress } = await createProject()
    await writeProgress("one", NEW_STAGES)
    await writeProgress("finished", FINISHED_STAGES)
    await writeProgress("broken", BROKEN_STAGES)
    const brokenPath = path.join(cwd, ".workflow/broken/progress.json")
    const names = ["Command output", "two", "finished", "broken"]
    const commands = [...names.map((name) => `/workflow resume ${name}`), "/workflow stop"]

    expect(await run(commands)).toStrictEqual([
      INVALID_NAME,
      "error: There's no run named 'two' here",
      "error: 'finished' is already finished",
      `error: Failed to validate the progress at '${brokenPath}' -> ${BROKEN_REASON}`,
      NOT_ON_A_RUN,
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
      "info: There's no unfinished run here. Use /workflow start to start one.",
    ])
  })
})

describe("/workflow", () => {
  it("should remember the run after Pi restarts, until it's stopped", async () => {
    const { run, createSession } = await createProject()
    const { sessionFile } = createSession()

    expect(await run(["/workflow start feature one"], { sessionFile })).toHaveLength(1)
    expect(await run(["/workflow stop"], { sessionFile })).toStrictEqual(["info: Stopped one."])
    expect(await run(["/workflow stop"], { sessionFile })).toStrictEqual([NOT_ON_A_RUN])
  })

  it("should stop a run that can't be loaded", async () => {
    const { run, writeProgress, createSession } = await createProject()
    const { sessionFile } = createSession()
    await run(["/workflow start feature one"], { sessionFile })
    await writeProgress("one", BROKEN_STAGES)

    expect(await run(["/workflow stop", "/tools"], { sessionFile })).toStrictEqual([
      "info: Stopped the run.",
      "info: no workflow tool",
    ])
  })

  it("should not resume a run whose own workflow is broken", async () => {
    const { run, configPath, writeConfig, writeProgress } = await createProject()
    await writeConfig([], { workflow: "research" })
    await writeProgress("one", READING_STAGES, "research")
    const researchPath = path.join(path.dirname(configPath), "research.yaml")
    const [resumeError, ...rest] = await run(["/workflow resume one", "/workflow stop"])

    expect(resumeError).toStartWith(`error: Failed to validate the workflow config at '${researchPath}'`)
    expect(rest).toStrictEqual([NOT_ON_A_RUN])
  })

  it("should still stop a run whose workflow is gone, and say so when it's resumed", async () => {
    const { run, configPath, createSession } = await createProject()
    const { sessionFile } = createSession()
    await run(["/workflow start feature one"], { sessionFile })
    await rm(configPath)
    const [stopped, resumeError, ...rest] = await run(["/workflow stop", "/workflow resume", "/workflow stop"], {
      sessionFile,
    })

    expect(stopped).toBe("info: Stopped one.")
    expect(resumeError).toStartWith(`error: Failed to read the workflow config at '${configPath}'`)
    expect(rest).toStrictEqual([NOT_ON_A_RUN])
  })

  it("should show how to use it for anything else", async () => {
    const { run } = await createProject()

    expect(await run(["/workflow", "/workflow constructor"])).toStrictEqual([USAGE, USAGE])
  })
})

const SUGGESTION = /^(?:→| ) (?<name>\S+)$/v

const readSuggestions = async (pi: Awaited<ReturnType<typeof openPi>>) => {
  const { rows } = await pi.readRows()
  const lines = rows.map((row) => stripANSI(row).trimEnd())
  // Skip what's above the input, because Pi's welcome text lists the skills in the same way.
  const inputIndex = lines.findIndex((line) => line.startsWith("/workflow"))
  return lines.slice(inputIndex).flatMap((line) => SUGGESTION.exec(line)?.groups?.["name"] ?? [])
}

describe("/workflow suggestions", () => {
  it("should suggest the subcommands", async () => {
    const { open } = await createProject()
    await using pi = await open()

    pi.write("/workflow st")
    await pi.waitFor("→ start")

    expect(await readSuggestions(pi)).toStrictEqual(["start", "stop"])
  })

  it("should suggest nothing for a complete subcommand, so Enter runs it", async () => {
    const { open } = await createProject()
    await using pi = await open()

    pi.write("/workflow sto")
    await pi.waitFor("→ stop")
    pi.write("p")
    await pi.waitUntilGone("→ stop")
    pi.write("\r")
    await pi.waitFor("This session isn't on a workflow run.")
  })

  it("should suggest the workflows after start, and put the picked one in the command", async () => {
    const { open, writeConfig, getProgressFile } = await createProject()
    await writeConfig([READ], { workflow: "research" })
    await using pi = await open()

    pi.write("/workflow start R")
    await pi.waitFor("→ research")
    pi.write("\t")
    await pi.waitFor("/workflow start research")
    pi.send(" one")
    await pi.waitFor("Started one.")

    expect(await getProgressFile("one").json()).toStrictEqual({ workflow: "research", stages: READING_STAGES })
  })

  it("should suggest nothing for a new run's name", async () => {
    const { open, writeConfig } = await createProject()
    await writeConfig([READ], { workflow: "research" })
    await using pi = await open()

    pi.write("/workflow start r")
    await pi.waitFor("→ research")
    pi.write(" r")
    await pi.waitUntilGone("→ research")
  })

  it("should suggest the unfinished runs after resume, until one's name is complete", async () => {
    const { open, writeProgress } = await createProject()
    await writeProgress("one", NEW_STAGES)
    await writeProgress("one-more", NEW_STAGES)
    await writeProgress("old", FINISHED_STAGES)
    await writeProgress("odd", BROKEN_STAGES)
    await using pi = await open()

    pi.write("/workflow resume o")
    await pi.waitFor("→ one")

    expect(await readSuggestions(pi)).toStrictEqual(["one", "one-more"])

    pi.write("ne")
    await pi.waitUntilGone("one-more")
    pi.write("\r")
    await pi.waitFor("Resumed one at Plan.")
  })

  it("should suggest the runs of the project that the session belongs to", async () => {
    const { open, writeProgress } = await createProject()
    const otherProject = await createProject()
    await writeProgress("run-here", NEW_STAGES)
    await otherProject.writeProgress("run-there", NEW_STAGES)
    const { sessionFile } = otherProject.createSession()
    await using pi = await open({ sessionFile })

    pi.write("/workflow resume r")
    await pi.waitFor("→ run-there")

    expect(await readSuggestions(pi)).toStrictEqual(["run-there"])
  })
})
