import { describe, expect, it } from "bun:test"
import { chmod, mkdir, readdir, rm } from "node:fs/promises"
import path from "node:path"

import bun from "bun"

import { createProject, NEW_STAGES } from "#hosts/macbook/files/pi/extensions/__tests__/create-project.ts"

const STARTED = "info: Started one."
const STARTED_UNNAMED = "info: Started feature. The run doesn't have a name yet."

const INVALID_NAME =
  "refused: A run's name has to be one word, with only letters, numbers, dashes, and underscores, like 'csv-export'"

const FOLDER_MISSING = 'folder must be "delete" or "keep" (was missing)'

const callWorkflow = (call: object) => ({ name: "workflow", arguments: call })
const go = (stage: string, options: object = {}) => callWorkflow({ action: "go", stage, ...options })
const nameRun = (name: string) => callWorkflow({ action: "name", name })
const finishRun = (folder: string) => callWorkflow({ action: "finish", folder })

describe("using the tool", () => {
  it("should go through a whole run, with a piece added late, and leave it at the end", async () => {
    const { run, getProgressFile } = await createProject()
    const addPiece = callWorkflow({
      action: "add-items",
      items: [{ title: "Output", items: [{ title: "Return" }, { title: "Print" }] }],
    })
    const addLatePiece = callWorkflow({ action: "add-items", items: [{ title: "Errors" }] })

    const shown = await run(["/workflow start feature one", "Go", "Next", "/tools", "/workflow stop"], {
      replies: [
        [addPiece, go("1a Rundown"), go("1a Build")],
        [callWorkflow({ action: "add-stage", stage: "Comments", after: "1a Build" }), go("1a Comments")],
        [callWorkflow({ action: "remove", item: "1b" }), go("1 Commit"), addLatePiece],
        [],
        [callWorkflow({ action: "rename", item: "2", title: "Failures" }), go("Final review", { skipped: true })],
        [callWorkflow({ action: "finish", folder: "keep" })],
      ],
    })

    expect(shown).toStrictEqual([
      STARTED,
      `agent: Added the items.

Plan (current)
1 Output
  1a Return: Rundown, Build
  1b Print: Rundown, Build
  1 Commit
Final review`,
      "agent: Now at 1a Rundown.",
      "agent: Now at 1a Build.",
      `agent: Added the stage.

Plan (done)
1 Output
  1a Return: Rundown (done), Build (current), Comments
  1b Print: Rundown, Build
  1 Commit
Final review`,
      "agent: Now at 1a Comments.",
      `agent: Removed 1b.

Plan (done)
1 Output
  1a Return: Rundown (done), Build (done), Comments (current)
  1 Commit
Final review`,
      "agent: Now at 1 Commit.",
      `agent: Added the items.

Plan (done)
1 Output
  1a Return: Rundown (done), Build (done), Comments (done)
  1 Commit (current)
2 Errors
  (no sub-piece yet)
  2 Commit
Final review`,
      `agent: Renamed 2.

Plan (done)
1 Output
  1a Return: Rundown (done), Build (done), Comments (done)
  1 Commit (current)
2 Failures
  (no sub-piece yet)
  2 Commit
Final review`,
      "agent: Now at Final review.",
      "agent: Finished one.",
      "info: no workflow tool",
      "info: This session isn't on a workflow run.",
    ])

    const done = { done: true, current: false }
    const notDone = { done: false, current: false }
    const subPieceStages = [
      { name: "Rundown", ...done },
      { name: "Build", ...done },
      { name: "Comments", ...done },
    ]

    expect(await getProgressFile("one").json()).toStrictEqual({
      workflow: "feature",
      stages: [
        { name: "Plan", ...done },
        {
          forEach: "piece",
          items: [
            {
              title: "Output",
              stages: [
                { forEach: "sub-piece", items: [{ title: "Return", stages: subPieceStages }] },
                { name: "Commit", ...notDone },
              ],
            },
            {
              title: "Failures",
              stages: [
                { forEach: "sub-piece", items: [] },
                { name: "Commit", ...notDone },
              ],
            },
          ],
        },
        { name: "Final review", ...done },
      ],
    })
  })

  it("should show the list, and say so when it's already at a stage", async () => {
    const { run } = await createProject()

    expect(
      await run(["/workflow start feature one", "Go"], { replies: [[callWorkflow({ action: "list" }), go("Plan")]] }),
    ).toStrictEqual([STARTED, "agent: Plan (current)\n(no piece yet)\nFinal review", "agent: Already at Plan."])
  })

  it("should only show the list while the run has no name", async () => {
    const { run, cwd } = await createProject()
    const calls = [callWorkflow({ action: "list" }), go("Final review"), finishRun("keep")]
    const refusal = "refused: The run doesn't have a name yet, name it first"

    expect(await run(["/workflow start feature", "Go", "/tools"], { replies: [calls] })).toStrictEqual([
      STARTED_UNNAMED,
      "agent: Plan (current)\n(no piece yet)\nFinal review",
      refusal,
      refusal,
      "info: has the workflow tool",
    ])
    expect(await readdir(cwd)).toStrictEqual(["index.ts"])
  })

  it("should add a stage of its own before another one", async () => {
    const { run, getProgressFile } = await createProject()
    const add = { action: "add-stage", stage: "Migrate", prompt: "Migrate the data.", before: "Final review" }
    await run(["/workflow start feature one", "Go"], { replies: [[callWorkflow(add)]] })
    const migrate = { name: "Migrate", done: false, current: false, prompt: "Migrate the data." }

    expect(await getProgressFile("one").json()).toStrictEqual({
      workflow: "feature",
      stages: NEW_STAGES.toSpliced(-1, 0, migrate),
    })
  })

  it("should add an item inside another one", async () => {
    const { run } = await createProject()
    const addPiece = callWorkflow({ action: "add-items", items: [{ title: "Output" }] })
    const addSubPiece = callWorkflow({ action: "add-items", items: [{ title: "Return" }], in: "1" })
    const shown = await run(["/workflow start feature one", "Go"], { replies: [[addPiece, addSubPiece]] })

    expect(shown.at(-1)).toContain("\n1 Output\n  1a Return: Rundown, Build\n")
  })

  it("should refuse when the change can't be saved", async () => {
    const { cwd, run, getProgressFile } = await createProject()
    const shown = await run(["/workflow start feature one", "Go"], {
      replies: [
        async () => {
          // Take the name of the file that a save writes first.
          await mkdir(path.join(cwd, ".workflow/one/progress.json.new"))
          return [go("Final review")]
        },
      ],
    })

    expect(shown.at(-1)).toStartWith("refused: Failed to save the progress at ")
    expect(await getProgressFile("one").json()).toStrictEqual({ workflow: "feature", stages: NEW_STAGES })
  })

  it("should remove a stage", async () => {
    const { run } = await createProject()
    const remove = callWorkflow({ action: "remove", stage: "Final review" })

    expect(await run(["/workflow start feature one", "Go"], { replies: [[remove]] })).toStrictEqual([
      STARTED,
      "agent: Removed Final review.\n\nPlan (current)\n(no piece yet)",
    ])
  })

  it("should show the list when it refuses, and change nothing", async () => {
    const { run, getProgressFile } = await createProject()

    expect(await run(["/workflow start feature one", "Go"], { replies: [[go("Build")]] })).toStrictEqual([
      STARTED,
      "refused: There's no stage named 'Build'\n\nPlan (current)\n(no piece yet)\nFinal review",
    ])
    expect(await getProgressFile("one").json()).toStrictEqual({ workflow: "feature", stages: NEW_STAGES })
  })

  it.each<[string, object, string]>([
    ["a missing field", { action: "go" }, "stage must be a string (was missing)"],
    ["a missing name", { action: "name" }, "name must be a string (was missing)"],
    ["finishing without saying what happens to the folder", { action: "finish" }, FOLDER_MISSING],
    ["a field that's for another action", { action: "list", stage: "Plan" }, "stage must be removed"],
    [
      "more than one place for the items",
      { action: "add-items", items: [{ title: "Output" }], in: "1", after: "2" },
      "only one of `in`, `before`, and `after` can be set",
    ],
  ])("should refuse %s", async (_case, call, reason) => {
    const { run } = await createProject()

    expect(await run(["/workflow start feature one", "Go"], { replies: [[callWorkflow(call)]] })).toStrictEqual([
      STARTED,
      `refused: ${reason}`,
    ])
  })

  it.each<[string, object]>([
    ["neither a stage nor an item to remove", { action: "remove" }],
    ["both a stage and an item to remove", { action: "remove", stage: "Plan", item: "1" }],
    ["a stage without a place", { action: "add-stage", stage: "PR" }],
    ["a stage with two places", { action: "add-stage", stage: "PR", before: "Plan", after: "Plan" }],
    ["no items", { action: "add-items", items: [] }],
  ])("should refuse %s, and change nothing", async (_case, call) => {
    const { run, getProgressFile } = await createProject()
    const [, refusal] = await run(["/workflow start feature one", "Go"], { replies: [[callWorkflow(call)]] })

    expect(refusal).toStartWith("refused: ")
    expect(await getProgressFile("one").json()).toStrictEqual({ workflow: "feature", stages: NEW_STAGES })
  })

  it("should add items with the stages of the run's own workflow", async () => {
    const { run, writeConfig, getProgressFile } = await createProject()
    const read = { name: "Read", prompt: "Read it." }
    await writeConfig([read, { forEach: "question", stages: [{ name: "Answer", prompt: "Answer it." }] }], {
      workflow: "research",
    })
    const addQuestion = callWorkflow({ action: "add-items", items: [{ title: "Why" }] })
    await run(["/workflow start research one", "Go"], { replies: [[addQuestion]] })
    const answer = { name: "Answer", done: false, current: false }

    expect(await getProgressFile("one").json()).toStrictEqual({
      workflow: "research",
      stages: [
        { name: "Read", done: false, current: true },
        { forEach: "question", items: [{ title: "Why", stages: [answer] }] },
      ],
    })
  })

  it("should only need the config to add something", async () => {
    const { run, configPath, writeConfig } = await createProject()
    const shown = await run(["/workflow start feature one", "Go"], {
      replies: [
        async () => {
          await writeConfig([])
          return [go("Final review"), callWorkflow({ action: "add-items", items: [{ title: "Output" }] })]
        },
      ],
    })

    expect(shown).toStrictEqual([
      STARTED,
      "agent: Now at Final review.",
      `refused: Failed to validate the workflow config at '${configPath}' -> stages must be a list with an entry that isn't an optional stage\n\nPlan (done)\n(no piece yet)\nFinal review (current)`,
    ])
  })

  it("should keep what another session changed", async () => {
    const { run, writeProgress, getProgressFile } = await createProject()
    const build = { name: "Build", done: true, current: false }
    await run(["/workflow start feature one", "Go"], {
      replies: [
        async () => {
          await writeProgress("one", [...NEW_STAGES, build])
          return [go("Final review")]
        },
      ],
    })

    expect(await getProgressFile("one").json()).toStrictEqual({
      workflow: "feature",
      stages: [
        { name: "Plan", done: true, current: false },
        { forEach: "piece", items: [] },
        { name: "Final review", done: false, current: true },
        build,
      ],
    })
  })

  it("should not look for a finished run anymore", async () => {
    const { cwd, run, createSession } = await createProject()
    const { sessionFile } = createSession()
    await run(["/workflow start feature one", "Go"], { sessionFile, replies: [[finishRun("keep")]] })
    await rm(path.join(cwd, ".workflow"), { recursive: true })

    expect(await run(["/workflow stop"], { sessionFile })).toStrictEqual([
      "info: This session isn't on a workflow run.",
    ])
  })

  it("should leave a run that another session finished", async () => {
    const { run, writeProgress } = await createProject()

    expect(
      await run(["/workflow start feature one", "Go", "/tools"], {
        replies: [
          async () => {
            await writeProgress("one", [{ name: "Plan", done: true, current: false }])
            return [go("Plan")]
          },
        ],
      }),
    ).toStrictEqual([STARTED, "refused: This session isn't on an unfinished run anymore", "info: no workflow tool"])
  })
})

describe("naming the run", () => {
  it("should save the run with its name as typed, so the next call can change it", async () => {
    const { run, getProgressFile } = await createProject()
    const shown = await run(["/workflow start feature", "Go"], {
      replies: [[nameRun("Csv_export"), go("Final review")]],
    })

    expect(shown).toStrictEqual([STARTED_UNNAMED, "agent: Named the run Csv_export.", "agent: Now at Final review."])
    expect(await getProgressFile("Csv_export").json()).toStrictEqual({
      workflow: "feature",
      stages: [
        { name: "Plan", done: true, current: false },
        { forEach: "piece", items: [] },
        { name: "Final review", done: false, current: true },
      ],
    })
  })

  it("should refuse an invalid or a taken name, and take another one after that", async () => {
    const { cwd, run, writeProgress } = await createProject()
    await writeProgress("one", [{ name: "Read", done: false, current: true }])
    const names = ["csv export", "", "ONE", "two"]

    expect(
      await run(["/workflow start feature", "Go"], { replies: [names.map((name) => nameRun(name))] }),
    ).toStrictEqual([
      STARTED_UNNAMED,
      INVALID_NAME,
      INVALID_NAME,
      "refused: 'one' already exists, use another name",
      "agent: Named the run two.",
    ])

    const fileNames = await readdir(path.join(cwd, ".workflow"))

    expect(fileNames.toSorted()).toStrictEqual([".gitignore", "one", "two"])
  })

  it("should refuse a second name", async () => {
    const { run } = await createProject()

    expect(
      await run(["/workflow start feature", "Go", "/workflow stop"], { replies: [[nameRun("one"), nameRun("two")]] }),
    ).toStrictEqual([
      STARTED_UNNAMED,
      "agent: Named the run one.",
      "refused: The run is already named 'one', and a name is final",
      "info: Stopped one.",
    ])
  })

  it("should have no name again when the user goes back to before it got one, and keep the named run", async () => {
    const { run } = await createProject()
    const messages = ["/workflow start feature", "Go", "/go-back-to-start", "/workflow stop", "/workflow resume"]

    expect(await run(messages, { replies: [[nameRun("one")]] })).toStrictEqual([
      STARTED_UNNAMED,
      "agent: Named the run one.",
      "info: Stopped feature. The run had no name, so there's nothing to resume.",
      "info: Resumed one at Plan.",
    ])
  })
})

describe("deleting a finished run", () => {
  it("should delete the run's folder and nothing else", async () => {
    const { cwd, run, writeProgress } = await createProject()
    await writeProgress("two", NEW_STAGES)
    const runsDir = path.join(cwd, ".workflow")
    const writePlanAndFinish = async () => {
      await bun.write(path.join(runsDir, "one/plan.md"), "The plan.")
      return [finishRun("delete")]
    }

    expect(
      await run(["/workflow start feature one", "Go", "/tools", "/workflow stop"], { replies: [writePlanAndFinish] }),
    ).toStrictEqual([
      STARTED,
      "agent: Finished one and deleted its folder.",
      "info: no workflow tool",
      "info: This session isn't on a workflow run.",
    ])

    const fileNames = await readdir(runsDir)

    expect(fileNames.toSorted()).toStrictEqual([".gitignore", "two"])
  })

  it("should still finish the run when its folder can't be deleted", async () => {
    const { cwd, run } = await createProject()
    const runsDir = path.join(cwd, ".workflow")
    const lockAndFinish = async () => {
      await chmod(runsDir, 0o555)
      return [finishRun("delete")]
    }
    const [, refusal, ...rest] = await run(["/workflow start feature one", "Go", "/workflow stop"], {
      replies: [lockAndFinish],
    })
    await chmod(runsDir, 0o755)

    expect(refusal).toStartWith(
      `refused: Finished 'one', but its folder is still there -> failed to delete '${path.join(runsDir, "one")}' -> EACCES`,
    )
    expect(rest).toStrictEqual(["info: This session isn't on a workflow run."])
  })
})

describe("having the tool", () => {
  it("should only have it while the session is on a run", async () => {
    const { run } = await createProject()
    const messages = [
      "/tools",
      "/workflow start feature one",
      "/tools",
      "/workflow stop",
      "/tools",
      "/workflow resume",
      "/tools",
    ]

    expect(await run(messages)).toStrictEqual([
      "info: no workflow tool",
      STARTED,
      "info: has the workflow tool",
      "info: Stopped one.",
      "info: no workflow tool",
      "info: Resumed one at Plan.",
      "info: has the workflow tool",
    ])
  })

  it("should not let a script use it", async () => {
    const { run } = await createProject()
    const script = { name: "use_workflow_from_script", arguments: {} }

    expect(await run(["/workflow start feature one", "Go"], { replies: [[script]] })).toStrictEqual([
      STARTED,
      "refused: Tool workflow not found",
    ])
  })

  it("should still have it after Pi restarts", async () => {
    const { run, createSession } = await createProject()
    const { sessionFile } = createSession()
    await run(["/workflow start feature one"], { sessionFile })

    expect(await run(["/tools"], { sessionFile })).toStrictEqual(["info: has the workflow tool"])
  })

  it("should have it again when the user goes back to before the run was stopped", async () => {
    const { run } = await createProject()

    expect(
      await run(["Hi", "/workflow start feature one", "/workflow stop", "Bye", "/go-back-to-start", "/tools"]),
    ).toStrictEqual([STARTED, "info: Stopped one.", "info: has the workflow tool"])
  })

  it("should lose it when the user goes back to before the run started", async () => {
    const { run } = await createProject()

    expect(await run(["Hi", "/workflow start feature one", "/go-back", "/tools"])).toStrictEqual([
      STARTED,
      "info: no workflow tool",
    ])
  })
})
