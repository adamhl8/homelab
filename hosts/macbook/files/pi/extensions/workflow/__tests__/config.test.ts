import { describe, expect, it } from "bun:test"
import path from "node:path"

import { makeTempDir } from "@adamhl8/configs/test"
import bun, { Glob } from "bun"
import { isErr, messageChain } from "ts-explicit-errors"

import { loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"

const FIXTURE_PATH = path.join(import.meta.dir, "fixtures/workflow.yaml")
const REAL_WORKFLOWS_DIR = path.join(import.meta.dir, "../../../workflows")
const REAL_CONFIG_PATHS = await Array.fromAsync(new Glob("*.yaml").scan({ cwd: REAL_WORKFLOWS_DIR, absolute: true }))

const PLAN = { name: "Plan", prompt: "Write the plan." }
const BUILD = { name: "Build", prompt: "Build it." }

const writeConfig = async (text: string) => {
  const configPath = path.join(await makeTempDir(), "workflow.yaml")
  await bun.write(configPath, text)
  return configPath
}

const writePrompt = async (configPath: string, promptPath: string, text: string) =>
  bun.write(path.join(path.dirname(configPath), promptPath), text)

const getRefusal = async (configPath: string) => {
  const config = await loadWorkflowConfig(configPath)
  if (!isErr(config)) throw new Error("the config was accepted")
  return messageChain(config)
}

describe("loadWorkflowConfig", () => {
  it("should load nested loops and fill in the defaults", async () => {
    expect(await loadWorkflowConfig(FIXTURE_PATH)).toStrictEqual({
      prompt: "Ask me before you go to the next stage.",
      stages: [
        { name: "Plan", prompt: "Write the plan.", use: ["brainstorming"], optional: false },
        {
          forEach: "piece",
          stages: [
            {
              forEach: "sub-piece",
              stages: [
                { name: "Rundown", prompt: "Write the rundown.", use: [], optional: false },
                { name: "Build", prompt: "Build it.", use: [], optional: false },
                { name: "Comments", use: ["/cleanup-comments everything since the last commit"], optional: true },
              ],
            },
            { name: "Commit", prompt: "Suggest a commit message.", use: [], optional: false },
          ],
        },
        { name: "Final review", prompt: "Review the feature.", use: [], optional: false },
        { name: "PR", prompt: "Open a PR.", use: [], optional: true },
      ],
    })
  })

  it("should load every workflow in the repo", async () => {
    const configs = await Promise.all(REAL_CONFIG_PATHS.map(async (configPath) => loadWorkflowConfig(configPath)))

    expect(configs).not.toBeEmpty()
    expect(configs.filter((config) => isErr(config))).toStrictEqual([])
  })

  it("should keep the line breaks in a prompt", async () => {
    const configPath = await writeConfig(`
prompt: |
  Ask me first.

  - Only I can skip a stage.
stages:
  - name: Plan
    prompt: |
      Write the plan.
      Then go on.
`)

    expect(await loadWorkflowConfig(configPath)).toStrictEqual({
      prompt: "Ask me first.\n\n- Only I can skip a stage.\n",
      stages: [{ name: "Plan", prompt: "Write the plan.\nThen go on.\n", use: [], optional: false }],
    })
  })

  it("should read a prompt from its file wherever a prompt can be", async () => {
    const configPath = await writeConfig(`
prompt: every-stage.md
stages:
  - name: Plan
    prompt: Write the plan.
  - forEach: piece
    stages:
      - forEach: sub-piece
        stages:
          - name: Build
            prompt: build.md
`)
    await writePrompt(configPath, "every-stage.md", "Ask me first.\n\n- Only I can skip a stage.\n")
    await writePrompt(configPath, "build.md", "Build it.\n")

    expect(await loadWorkflowConfig(configPath)).toStrictEqual({
      prompt: "Ask me first.\n\n- Only I can skip a stage.\n",
      stages: [
        { name: "Plan", prompt: "Write the plan.", use: [], optional: false },
        {
          forEach: "piece",
          stages: [
            {
              forEach: "sub-piece",
              stages: [{ name: "Build", prompt: "Build it.\n", use: [], optional: false }],
            },
          ],
        },
      ],
    })
  })

  it.each([
    ["in a folder with a space in its name", "my prompts/plan.md"],
    ["outside of the config's folder", "../plan.md"],
    ["with a line break after it", "plan.md\n"],
  ])("should accept a path %s", async (_case, promptPath) => {
    const configPath = path.join(await makeTempDir(), "config/workflow.yaml")
    await bun.write(configPath, JSON.stringify({ stages: [{ ...PLAN, prompt: promptPath }] }))
    await writePrompt(configPath, promptPath.trim(), "Write the plan.")

    expect(await loadWorkflowConfig(configPath)).toMatchObject({ stages: [PLAN] })
  })

  it("should accept an absolute path", async () => {
    const promptPath = path.join(await makeTempDir(), "plan.md")
    await bun.write(promptPath, "Write the plan.")
    const configPath = await writeConfig(JSON.stringify({ stages: [{ ...PLAN, prompt: promptPath }] }))

    expect(await loadWorkflowConfig(configPath)).toMatchObject({ stages: [PLAN] })
  })

  it.each([
    ["has more than one line", "Read this first:\nplan.md"],
    ["has a period after the file name", "Write plan.md."],
  ])("should keep a prompt that %s as text", async (_case, prompt) => {
    const stages = [{ ...PLAN, prompt }]
    const configPath = await writeConfig(JSON.stringify({ stages }))

    expect(await loadWorkflowConfig(configPath)).toMatchObject({ stages })
  })

  it("should accept a config without a prompt, and the same stage name in different lists", async () => {
    const configPath = await writeConfig(JSON.stringify({ stages: [PLAN, { forEach: "piece", stages: [PLAN] }] }))

    expect(isErr(await loadWorkflowConfig(configPath))).toBe(false)
  })

  it.each([
    ["an unknown field in a stage", [{ ...PLAN, doneWhen: [] }], "stages[0].doneWhen must be removed"],
    [
      "an unknown field in a loop",
      [PLAN, { forEach: "piece", stages: [BUILD], name: "Pieces" }],
      "stages[1].name must be removed",
    ],
    [
      "an unknown field in a nested loop",
      [PLAN, { forEach: "piece", stages: [{ forEach: "sub-piece", stages: [{ ...BUILD, commit: "wip" }] }] }],
      "stages[1].stages[0].stages[0].commit must be removed",
    ],
    ["a missing field", [{ prompt: "Write the plan." }], "stages[0].name must be a string (was missing)"],
    [
      "a stage in a loop with neither a prompt nor anything to use",
      [PLAN, { forEach: "piece", stages: [{ name: "Build" }] }],
      "stages[1].stages[0].prompt must be set when `use` is empty",
    ],
    ["a blank prompt", [{ ...PLAN, prompt: " ", use: ["typescript"] }], "stages[0].prompt must be non-blank"],
    ["a loop without stages", [PLAN, { forEach: "piece" }], "stages[1].stages must be an array (was missing)"],
    ["a loop without forEach", [PLAN, { stages: [BUILD] }], "stages[1].forEach must be a string (was missing)"],
    ["a blank name", [{ ...PLAN, name: " " }], "stages[0].name must be non-blank"],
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
      "two loops in one list",
      [
        PLAN,
        {
          forEach: "piece",
          stages: [{ forEach: "sub-piece", stages: [BUILD] }, PLAN, { forEach: "fix", stages: [BUILD] }],
        },
      ],
      "stages[1].stages[2] must be a stage, because its list already has a loop",
    ],
    [
      "a loop before the first stage",
      [{ forEach: "piece", stages: [BUILD] }],
      "stages[0] must be a stage that isn't optional",
    ],
    ["an optional first stage", [{ ...PLAN, optional: true }, BUILD], "stages[0] must be a stage that isn't optional"],
  ])("should refuse %s and name the field", async (_case, stages, reason) => {
    const configPath = await writeConfig(JSON.stringify({ stages }))

    expect(await getRefusal(configPath)).toBe(`failed to validate the workflow config at '${configPath}' -> ${reason}`)
  })

  it("should name every bad field", async () => {
    const stages = [
      { ...PLAN, promt: "" },
      { ...BUILD, name: "" },
    ]
    const refusal = await getRefusal(await writeConfig(JSON.stringify({ stages })))

    expect(refusal).toContain("stages[0].promt must be removed")
    expect(refusal).toContain("stages[1].name must be non-blank")
  })

  it("should say where a prompt's file should be when it's missing", async () => {
    const configPath = await writeConfig(JSON.stringify({ stages: [{ ...PLAN, prompt: "biuld.md" }] }))
    const promptPath = path.join(path.dirname(configPath), "biuld.md")

    expect(await getRefusal(configPath)).toStartWith(`failed to read the prompt at '${promptPath}' -> `)
  })

  it("should refuse a blank prompt file", async () => {
    const configPath = await writeConfig(JSON.stringify({ stages: [{ ...PLAN, prompt: "plan.md" }] }))
    await writePrompt(configPath, "plan.md", " \n")
    const promptPath = path.join(path.dirname(configPath), "plan.md")

    expect(await getRefusal(configPath)).toBe(`failed to validate the prompt at '${promptPath}' -> must be non-blank`)
  })

  it("should refuse an empty file", async () => {
    const configPath = await writeConfig("")

    expect(await getRefusal(configPath)).toBe(
      `failed to validate the workflow config at '${configPath}' -> must be an object`,
    )
  })

  it("should say where the file is when it isn't valid YAML", async () => {
    const configPath = await writeConfig("{ nope")

    expect(await getRefusal(configPath)).toStartWith(`failed to parse the workflow config at '${configPath}' -> `)
  })

  it("should say where the file should be when it's missing", async () => {
    const configPath = path.join(await makeTempDir(), "missing.yaml")

    expect(await getRefusal(configPath)).toStartWith(`failed to read the workflow config at '${configPath}' -> `)
  })
})
