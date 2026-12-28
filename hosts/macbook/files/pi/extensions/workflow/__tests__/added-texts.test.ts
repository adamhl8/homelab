import { describe, expect, it } from "bun:test"
import path from "node:path"

import bun from "bun"

import { createProject } from "#hosts/macbook/files/pi/extensions/__tests__/create-project.ts"

const STAGES = ["Plan", "Build", "Review"].map((name) => ({ name, prompt: `Do the ${name}.` }))
const PROMPT_TEXT = 'For every stage of the workflow "feature":\n\nAsk me first.'
const STOP_TEXT = "The workflow run has stopped. Its instructions above no longer apply."
const NAME_REMINDER =
  "This run doesn't have a name or a folder yet. Name it with the `workflow` tool's `name` action as soon as it's clear what it's about, and before you go to the next stage or finish the run. Use two to four words with dashes between them that say what the work is, like \"csv-export\". If the user gives you a name, use that one."
const COMPACT_TOKENS = 10_000
const LONG_MESSAGE = "long ".repeat(COMPACT_TOKENS)

const call = (name: string, options: object) => ({ name, arguments: options })
const go = (stage: string) => call("workflow", { action: "go", stage })
const echo = (text: string) => call("bash", { command: `printf ${text}` })
const typeMessage = (message: string) => call("type_message", { message })

const STAGE_LINE = /^Workflow "feature", now at (?<stage>\w+)\./v
const SUMMARY_START = "The conversation history before this point was compacted"

const shorten = (text: string) => {
  const stage = STAGE_LINE.exec(text)?.groups?.["stage"]
  if (stage) return `[${stage}]`
  if (text === PROMPT_TEXT) return "[prompt]"
  if (text === STOP_TEXT) return "[stop]"
  if (text.startsWith(SUMMARY_START)) return "[summary]"
  return text.startsWith("long") ? "long" : text
}

const createTextProject = async () => {
  const project = await createProject()
  await project.writeConfig(STAGES, { prompt: "Ask me first." })
  const getShortRequests: typeof project.getRequests = async (messages, options) => {
    const requests = await project.getRequests(messages, options)
    return requests.map((texts) => texts.map((text) => shorten(text)))
  }
  return { ...project, getShortRequests }
}

describe("adding the texts", () => {
  it("should give the agent the whole text of the workflow and the stage", async () => {
    const { cwd, getRequests } = await createTextProject()

    expect(await getRequests(["/workflow start feature one", "Hi"])).toStrictEqual([
      [
        PROMPT_TEXT,
        `Workflow "feature", now at Plan.\nNext: Build.\nThis run is named "one". Its folder is ${cwd}/.workflow/one\n\nDo the Plan.`,
        "Hi",
      ],
    ])
  })

  it("should ask the agent to name the run, and add only the stage's text again once it did", async () => {
    const { cwd, getRequests } = await createTextProject()
    const requests = await getRequests(["/workflow start feature", "Hi"], {
      replies: [[call("workflow", { action: "name", name: "one" })]],
    })

    expect(requests.at(-1)).toStrictEqual([
      PROMPT_TEXT,
      `Workflow "feature", now at Plan.\nNext: Build.\n${NAME_REMINDER}\n\nDo the Plan.`,
      "Hi",
      "Named the run one.",
      `Workflow "feature", now at Plan.\nNext: Build.\nThis run is named "one". Its folder is ${cwd}/.workflow/one\n\nDo the Plan.`,
    ])
  })

  it("should say what's wrong when the config of a run without a name breaks", async () => {
    const { configPath, getRequests, writeConfig } = await createTextProject()
    const requests = await getRequests(["/workflow start feature", "Hi", "Bye"], {
      replies: [
        async () => {
          await writeConfig([])
          return []
        },
      ],
    })

    expect(requests.at(-1)?.at(-2)).toStartWith(
      `The user has to fix this before the run can go on: failed to validate the workflow config at '${configPath}'`,
    )
  })

  it("should show them to the user too", async () => {
    const { open } = await createTextProject()
    await using pi = await open()

    pi.send("/workflow start feature one")
    await pi.waitFor("Ask me first.")
    await pi.waitFor('Workflow "feature", now at Plan.')
  })

  it("should add each one once, and only the last stage after two changes in one reply", async () => {
    const { getShortRequests } = await createTextProject()
    const requests = await getShortRequests(["/workflow start feature one", "Hi", "Go"], {
      replies: [[], [go("Build"), go("Review")]],
    })

    expect(requests.at(-1)).toStrictEqual([
      "[prompt]",
      "[Plan]",
      "Hi",
      "Done.",
      "Go",
      "Now at Build.",
      "Now at Review.",
      "[Review]",
    ])
  })

  it("should add the text of an earlier stage again when the agent goes back to it", async () => {
    const { getShortRequests } = await createTextProject()
    const requests = await getShortRequests(["/workflow start feature one", "Hi"], {
      replies: [[go("Build")], [go("Plan")]],
    })

    expect(requests.at(-1)).toStrictEqual([
      "[prompt]",
      "[Plan]",
      "Hi",
      "Now at Build.",
      "[Build]",
      "Now at Plan.",
      "[Plan]",
    ])
  })

  it("should add the new stage's text before a message that's waiting", async () => {
    const { getShortRequests } = await createTextProject()
    const requests = await getShortRequests(["/workflow start feature one", "Hi"], {
      replies: [[typeMessage("One more thing"), go("Build")]],
    })

    expect(requests).toStrictEqual([
      ["[prompt]", "[Plan]", "Hi"],
      ["[prompt]", "[Plan]", "Hi", "Typed it.", "Now at Build.", "[Build]", "One more thing"],
    ])
  })

  it("should replace the prompt when it changes, and say what's wrong while the config is broken", async () => {
    const { configPath, getShortRequests, writeConfig } = await createTextProject()
    const requests = await getShortRequests(["/workflow start feature one", "Hi", "Is it broken?", "Is it fixed?"], {
      replies: [
        async () => {
          await writeConfig([])
          return []
        },
        async () => {
          await writeConfig(STAGES, { prompt: "Go on by yourself." })
          return []
        },
      ],
    })

    expect(requests.at(-1)).toStrictEqual([
      "[prompt]",
      "[Plan]",
      "Hi",
      "Done.",
      `The user has to fix this before the run can go on: failed to validate the workflow config at '${configPath}' -> stages must be a list with an entry that isn't an optional stage`,
      "Is it broken?",
      "Done.",
      'For every stage of the workflow "feature":\n\nGo on by yourself.',
      "[Plan]",
      "Is it fixed?",
    ])
  })

  it("should add the new text of a prompt's file when only the file changes", async () => {
    const { configPath, getShortRequests, writeConfig } = await createTextProject()
    const promptFile = bun.file(path.join(path.dirname(configPath), "every-stage.md"))
    await writeConfig(STAGES, { prompt: "every-stage.md" })
    await promptFile.write("Ask me first.")
    const requests = await getShortRequests(["/workflow start feature one", "Hi", "Bye"], {
      replies: [
        async () => {
          await promptFile.write("Go on by yourself.")
          return []
        },
      ],
    })

    expect(requests.at(-1)).toStrictEqual([
      "[prompt]",
      "[Plan]",
      "Hi",
      "Done.",
      'For every stage of the workflow "feature":\n\nGo on by yourself.',
      "Bye",
    ])
  })

  it("should say what's wrong when the progress is broken", async () => {
    const { getRequests, writeProgress } = await createTextProject()
    const requests = await getRequests(["/workflow start feature one", "Hi", "Bye"], {
      replies: [
        async () => {
          await writeProgress("one", [{ name: "Plan" }])
          return []
        },
      ],
    })

    expect(requests.at(-1)?.at(-2)).toStartWith(
      "The user has to fix this before the run can go on: failed to load the run 'one' -> failed to validate the progress at ",
    )
  })

  it("should add nothing to a session that was never on a run", async () => {
    const { getRequests } = await createTextProject()

    expect(await getRequests(["Hi", "/add-note", "/workflow stop", "/workflow resume", "Bye"])).toStrictEqual([
      ["Hi"],
      ["Hi", "Done.", "A note.", "Bye"],
    ])
  })
})

describe("stopping", () => {
  it("should say so once, and add both texts again when the run is resumed", async () => {
    const { getShortRequests } = await createTextProject()
    const requests = await getShortRequests([
      "/workflow start feature one",
      "/workflow stop",
      "/workflow stop",
      "Hi",
      "/workflow resume",
      "Bye",
    ])

    expect(requests.at(-1)).toStrictEqual(["[prompt]", "[Plan]", "[stop]", "Hi", "Done.", "[prompt]", "[Plan]", "Bye"])
  })

  it.each([
    ["the agent finishes the run", call("workflow", { action: "finish", folder: "keep" }), ["Finished one."]],
    ["the user stops it during a reply", typeMessage("/workflow stop"), ["Typed it."]],
  ])("should say so before the next request when %s", async (_case, toolCall, results) => {
    const { getShortRequests } = await createTextProject()
    const requests = await getShortRequests(["/workflow start feature one", "Hi"], { replies: [[toolCall]] })

    expect(requests.at(-1)).toStrictEqual(["[prompt]", "[Plan]", "Hi", ...results, "[stop]"])
  })

  it("should say so when another session finishes the run", async () => {
    const { getShortRequests, writeProgress } = await createTextProject()
    const requests = await getShortRequests(["/workflow start feature one", "Hi", "Bye"], {
      replies: [
        async () => {
          await writeProgress("one", [{ name: "Plan", done: true, current: false }])
          return []
        },
      ],
    })

    expect(requests.at(-1)).toStrictEqual(["[prompt]", "[Plan]", "Hi", "Done.", "[stop]", "Bye"])
  })

  it("should add only the stage's text when the user switches to another run of the same workflow", async () => {
    const { cwd, getRequests } = await createTextProject()
    const requests = await getRequests(["/workflow start feature one", "/workflow start feature two", "Hi"])
    const stageTexts = ["one", "two"].map(
      (name) =>
        `Workflow "feature", now at Plan.\nNext: Build.\nThis run is named "${name}". Its folder is ${cwd}/.workflow/${name}\n\nDo the Plan.`,
    )

    expect(requests.at(-1)).toStrictEqual([PROMPT_TEXT, ...stageTexts, "Hi"])
  })

  it("should add both texts of the other workflow when the user switches to a run of that one", async () => {
    const { cwd, getShortRequests, writeConfig } = await createTextProject()
    await writeConfig([{ name: "Read", prompt: "Read about it." }], { workflow: "research", prompt: "Take notes." })
    const requests = await getShortRequests(["/workflow start feature one", "/workflow start research two", "Hi"])

    expect(requests.at(-1)).toStrictEqual([
      "[prompt]",
      "[Plan]",
      'For every stage of the workflow "research":\n\nTake notes.',
      `Workflow "research", now at Read.\nThis is the last stage.\nThis run is named "two". Its folder is ${cwd}/.workflow/two\n\nRead about it.`,
      "Hi",
    ])
  })
})

describe("compacting", () => {
  it("should add both texts again when it happens between replies", async () => {
    const { compactAt, getShortRequests } = await createTextProject()
    await compactAt(COMPACT_TOKENS)
    const requests = await getShortRequests(["/workflow start feature one", LONG_MESSAGE, "Hi", "Bye"])

    expect(requests.slice(-2)).toStrictEqual([
      ["[summary]", "Done.", "[prompt]", "[Plan]", "Hi"],
      ["[summary]", "Done.", "[prompt]", "[Plan]", "Hi", "Done.", "Bye"],
    ])
  })

  it("should add them to the next request when it happens in the middle of a reply, and keep them", async () => {
    const { compactAt, getShortRequests } = await createTextProject()
    await compactAt(COMPACT_TOKENS)
    const requests = await getShortRequests(["/workflow start feature one", LONG_MESSAGE, "Bye"], {
      replies: [[echo("first")], [echo("second")]],
    })

    expect(requests).toStrictEqual([
      ["[prompt]", "[Plan]", "long"],
      ["[summary]", "first", "[prompt]", "[Plan]"],
      ["[summary]", "first", "second", "[prompt]", "[Plan]"],
      ["[summary]", "first", "second", "[prompt]", "[Plan]", "Done.", "Bye"],
    ])
  })

  it("should say that the run has stopped even when the user compacts right after", async () => {
    const { compactAt, getShortRequests } = await createTextProject()
    await compactAt(COMPACT_TOKENS)
    const requests = await getShortRequests([
      "/workflow start feature one",
      "Hi",
      "/workflow stop",
      "/compact-now",
      "Bye",
    ])

    expect(requests.at(-1)).toStrictEqual(["[summary]", "[stop]", "Bye"])
  })

  it("should say once that the run has stopped when the user compacts right before", async () => {
    const { compactAt, getShortRequests } = await createTextProject()
    await compactAt(COMPACT_TOKENS)
    const requests = await getShortRequests([
      "/workflow start feature one",
      "Hi",
      "/compact-now",
      "/workflow stop",
      "Bye",
      "Bye again",
    ])

    expect(requests.at(-1)).toStrictEqual(["[summary]", "Done.", "[stop]", "Bye", "Done.", "Bye again"])
  })
})
