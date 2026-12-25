import { afterAll, beforeAll, describe, expect, it } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import bun from "bun"
import { isErr, messageChain } from "ts-explicit-errors"

import { loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"

const FIXTURE_PATH = path.join(import.meta.dir, "fixtures/workflow.json")

const PLAN = { name: "Plan", prompt: "Write the plan.", doneWhen: ["approved"] }
const BUILD = { name: "Build", prompt: "Build it.", doneWhen: ["approved"] }

let tempDir: string

beforeAll(async () => {
  tempDir = await mkdtemp(path.join(tmpdir(), "workflow-config-"))
})

afterAll(async () => {
  await rm(tempDir, { recursive: true })
})

const writeConfig = async (text: string) => {
  const configPath = path.join(tempDir, `${bun.randomUUIDv7()}.json`)
  await bun.write(configPath, text)
  return configPath
}

const getRefusal = async (configPath: string) => {
  const config = await loadWorkflowConfig(configPath)
  if (!isErr(config)) throw new Error("the config was accepted")
  return messageChain(config)
}

describe("loadWorkflowConfig", () => {
  it("should load nested loops and fill in the defaults", async () => {
    expect(await loadWorkflowConfig(FIXTURE_PATH)).toStrictEqual({
      stages: [
        {
          name: "Plan",
          prompt: "Write the plan.",
          use: ["brainstorming"],
          doneWhen: ["approved"],
          optional: false,
          compact: false,
        },
        {
          forEach: "piece",
          compact: true,
          stages: [
            {
              forEach: "sub-piece",
              compact: false,
              stages: [
                {
                  name: "Build",
                  prompt: "Build it.",
                  use: [],
                  doneWhen: ["approved"],
                  optional: false,
                  compact: false,
                  commit: "wip",
                },
                {
                  name: "Comments",
                  use: ["/cleanup-comments"],
                  doneWhen: ["agent"],
                  optional: true,
                  compact: false,
                  commit: "wip",
                },
              ],
            },
            {
              name: "Commit",
              prompt: "Suggest a commit message.",
              use: [],
              doneWhen: ["approved", { command: 'test -z "$(git status --porcelain)"' }],
              optional: false,
              compact: false,
              commit: "squash",
            },
          ],
        },
        {
          name: "Final review",
          prompt: "Review the feature.",
          use: [],
          doneWhen: ["approved"],
          optional: false,
          compact: true,
        },
      ],
    })
  })

  it("should accept the same stage name in different lists", async () => {
    const configPath = await writeConfig(JSON.stringify({ stages: [PLAN, { forEach: "piece", stages: [PLAN] }] }))

    expect(isErr(await loadWorkflowConfig(configPath))).toBe(false)
  })

  it("should accept two loops in a row that each squash their own WIP commits", async () => {
    const wipAndSquash = [
      { ...BUILD, commit: "wip" },
      { ...PLAN, commit: "squash" },
    ]
    const loops = ["piece", "fix"].map((forEach) => ({ forEach, stages: wipAndSquash }))
    const configPath = await writeConfig(JSON.stringify({ stages: [PLAN, ...loops] }))

    expect(isErr(await loadWorkflowConfig(configPath))).toBe(false)
  })

  it.each([
    ["an unknown field in a stage", [{ ...PLAN, doneWen: [] }], "stages[0].doneWen must be removed"],
    [
      "an unknown field in a loop",
      [PLAN, { forEach: "piece", stages: [BUILD], name: "Pieces" }],
      "stages[1].name must be removed",
    ],
    [
      "an unknown field in a nested loop",
      [PLAN, { forEach: "piece", stages: [{ forEach: "sub-piece", stages: [{ ...BUILD, commits: "wip" }] }] }],
      "stages[1].stages[0].stages[0].commits must be removed",
    ],
    [
      "a missing field",
      [{ prompt: "Write the plan.", doneWhen: ["approved"] }],
      "stages[0].name must be a string (was missing)",
    ],
    [
      "a stage in a loop with neither a prompt nor anything to use",
      [PLAN, { forEach: "piece", stages: [{ name: "Build", doneWhen: ["approved"] }] }],
      "stages[1].stages[0].prompt must be set when `use` is empty",
    ],
    ["a blank prompt", [{ ...PLAN, prompt: " ", use: ["typescript"] }], "stages[0].prompt must be non-blank"],
    ["a loop without stages", [PLAN, { forEach: "piece" }], "stages[1].stages must be an array (was missing)"],
    ["a loop without forEach", [PLAN, { stages: [BUILD] }], "stages[1].forEach must be a string (was missing)"],
    ["a blank name", [{ ...PLAN, name: " " }], "stages[0].name must be non-blank"],
    [
      "an unknown condition",
      [{ ...PLAN, doneWhen: ["aproved"] }],
      'stages[0].doneWhen[0] must be "agent" or "approved"',
    ],
    ["no conditions", [{ ...PLAN, doneWhen: [] }], "stages[0].doneWhen must be non-empty"],
    ["no stages", [], "stages must be a list with an entry that isn't an optional stage"],
    [
      "a list with only optional stages",
      [PLAN, { forEach: "piece", stages: [{ ...BUILD, optional: true }] }],
      "stages[1].stages must be a list with an entry that isn't an optional stage",
    ],
    [
      "a repeated stage name",
      [PLAN, { forEach: "piece", stages: [BUILD, BUILD] }],
      "stages[1].stages[1].name must be unique in its list",
    ],
    [
      "a repeated loop",
      [PLAN, { forEach: "piece", stages: [BUILD, { forEach: "piece", stages: [BUILD] }] }],
      "stages[1].stages[1].forEach must be unique in the config",
    ],
    [
      "a loop before the first stage",
      [{ forEach: "piece", stages: [BUILD] }],
      "stages[0] must be a stage that isn't optional",
    ],
    ["an optional first stage", [{ ...PLAN, optional: true }, BUILD], "stages[0] must be a stage that isn't optional"],
    [
      "WIP commits that are never squashed",
      [PLAN, { forEach: "piece", stages: [{ ...BUILD, commit: "wip" }] }],
      "stages[1].stages[0].commit must be followed by a squash stage that isn't optional",
    ],
    [
      "WIP commits after the last squash stage",
      [
        { ...PLAN, commit: "squash" },
        { ...BUILD, commit: "wip" },
      ],
      "stages[1].commit must be followed by a squash stage that isn't optional",
    ],
    [
      "WIP commits with an optional squash stage",
      [
        PLAN,
        {
          forEach: "piece",
          stages: [
            { ...BUILD, commit: "wip" },
            { ...PLAN, commit: "squash", optional: true },
          ],
        },
      ],
      "stages[1].stages[0].commit must be followed by a squash stage that isn't optional",
    ],
  ])("should refuse %s and name the field", async (_case, stages, reason) => {
    const configPath = await writeConfig(JSON.stringify({ stages }))

    expect(await getRefusal(configPath)).toBe(`failed to validate the workflow config at '${configPath}' -> ${reason}`)
  })

  it("should name every bad field", async () => {
    const stages = [
      { ...PLAN, doneWen: [] },
      { ...BUILD, name: "" },
    ]
    const refusal = await getRefusal(await writeConfig(JSON.stringify({ stages })))

    expect(refusal).toContain("stages[0].doneWen must be removed")
    expect(refusal).toContain("stages[1].name must be non-blank")
  })

  it("should say where the file is when it isn't valid JSON", async () => {
    const configPath = await writeConfig("{ nope")

    expect(await getRefusal(configPath)).toStartWith(`failed to parse the workflow config at '${configPath}' -> `)
  })

  it("should say where the file should be when it's missing", async () => {
    const configPath = path.join(tempDir, "missing.json")

    expect(await getRefusal(configPath)).toStartWith(`failed to read the workflow config at '${configPath}' -> `)
  })
})
