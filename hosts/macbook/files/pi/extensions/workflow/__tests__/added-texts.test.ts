import { describe, expect, it } from "bun:test"
import path from "node:path"

import bun from "bun"

import { createProject } from "#hosts/macbook/files/pi/extensions/__tests__/create-project.ts"

const STAGES = ["Plan", "Build", "Review"].map((name) => ({ name, prompt: `Do the ${name}.` }))
const PROMPT_TEXT = 'For every stage of the workflow "one":\n\nAsk me first.'
const STOP_TEXT = "The workflow has stopped. Its instructions above no longer apply."
const COMPACT_TOKENS = 10_000
const LONG_MESSAGE = "long ".repeat(COMPACT_TOKENS)

const call = (name: string, options: object) => ({ name, arguments: options })
const go = (stage: string) => call("workflow", { action: "go", stage })
const echo = (text: string) => call("bash", { command: `printf ${text}` })
const typeMessage = (message: string) => call("type_message", { message })

const STAGE_LINE = /^Workflow "(?<workflowName>\w+)", now at (?<stage>\w+)\./v
const SUMMARY_START = "The conversation history before this point was compacted"

const shorten = (text: string) => {
  const { workflowName, stage } = STAGE_LINE.exec(text)?.groups ?? {}
  if (stage) return workflowName === "one" ? `[${stage}]` : `[${String(workflowName)}: ${stage}]`
  if (text === PROMPT_TEXT) return "[prompt]"
  if (text === STOP_TEXT) return "[stop]"
  if (text.startsWith(SUMMARY_START)) return "[summary]"
  return text.startsWith("long") ? "long" : text
}

const createTextProject = async () => {
  const project = await createProject()
  await project.writeConfig(STAGES, "Ask me first.")
  const getShortRequests: typeof project.getRequests = async (messages, options) => {
    const requests = await project.getRequests(messages, options)
    return requests.map((texts) => texts.map((text) => shorten(text)))
  }
  return { ...project, getShortRequests }
}

describe("adding the texts", () => {
  it("should give the agent the whole text of the workflow and the stage", async () => {
    const { cwd, getRequests } = await createTextProject()

    expect(await getRequests(["/workflow start one", "Hi"])).toStrictEqual([
      [
        PROMPT_TEXT,
        `Workflow "one", now at Plan.\nNext: Build.\nIts folder is ${cwd}/.workflow/one\n\nDo the Plan.`,
        "Hi",
      ],
    ])
  })

  it("should show them to the user too", async () => {
    const { open } = await createTextProject()
    await using pi = await open()

    pi.send("/workflow start one")
    await pi.waitFor("Ask me first.")
    await pi.waitFor('Workflow "one", now at Plan.')
  })

  it("should add each one once, and only the last stage after two changes in one reply", async () => {
    const { getShortRequests } = await createTextProject()
    const requests = await getShortRequests(["/workflow start one", "Hi", "Go"], {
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
    const requests = await getShortRequests(["/workflow start one", "Hi"], { replies: [[go("Build")], [go("Plan")]] })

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
    const requests = await getShortRequests(["/workflow start one", "Hi"], {
      replies: [[typeMessage("One more thing"), go("Build")]],
    })

    expect(requests).toStrictEqual([
      ["[prompt]", "[Plan]", "Hi"],
      ["[prompt]", "[Plan]", "Hi", "Typed it.", "Now at Build.", "[Build]", "One more thing"],
    ])
  })

  it("should replace the prompt when it changes, and say what's wrong while the config is broken", async () => {
    const { configPath, getShortRequests, writeConfig } = await createTextProject()
    const requests = await getShortRequests(["/workflow start one", "Hi", "Is it broken?", "Is it fixed?"], {
      replies: [
        async () => {
          await writeConfig([])
          return []
        },
        async () => {
          await writeConfig(STAGES, "Go on by yourself.")
          return []
        },
      ],
    })

    expect(requests.at(-1)).toStrictEqual([
      "[prompt]",
      "[Plan]",
      "Hi",
      "Done.",
      `The user has to fix this before the workflow can go on: failed to validate the workflow config at '${configPath}' -> stages must be a list with an entry that isn't an optional stage`,
      "Is it broken?",
      "Done.",
      'For every stage of the workflow "one":\n\nGo on by yourself.',
      "[Plan]",
      "Is it fixed?",
    ])
  })

  it("should add the new text of a prompt's file when only the file changes", async () => {
    const { configPath, getShortRequests, writeConfig } = await createTextProject()
    const promptFile = bun.file(path.join(path.dirname(configPath), "every-stage.md"))
    await writeConfig(STAGES, "every-stage.md")
    await promptFile.write("Ask me first.")
    const requests = await getShortRequests(["/workflow start one", "Hi", "Bye"], {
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
      'For every stage of the workflow "one":\n\nGo on by yourself.',
      "Bye",
    ])
  })

  it("should say what's wrong when the progress is broken", async () => {
    const { getRequests, writeProgress } = await createTextProject()
    const requests = await getRequests(["/workflow start one", "Hi", "Bye"], {
      replies: [
        async () => {
          await writeProgress("one", [{ name: "Plan" }])
          return []
        },
      ],
    })

    expect(requests.at(-1)?.at(-2)).toStartWith(
      "The user has to fix this before the workflow can go on: failed to load the workflow 'one' -> failed to validate the progress at ",
    )
  })

  it("should add nothing to a session that was never on a workflow", async () => {
    const { getRequests } = await createTextProject()

    expect(await getRequests(["Hi", "/add-note", "/workflow stop", "/workflow resume", "Bye"])).toStrictEqual([
      ["Hi"],
      ["Hi", "Done.", "A note.", "Bye"],
    ])
  })
})

describe("stopping", () => {
  it("should say so once, and add both texts again when the workflow is resumed", async () => {
    const { getShortRequests } = await createTextProject()
    const requests = await getShortRequests([
      "/workflow start one",
      "/workflow stop",
      "/workflow stop",
      "Hi",
      "/workflow resume",
      "Bye",
    ])

    expect(requests.at(-1)).toStrictEqual(["[prompt]", "[Plan]", "[stop]", "Hi", "Done.", "[prompt]", "[Plan]", "Bye"])
  })

  it.each([
    ["the agent finishes the workflow", call("workflow", { action: "finish" }), ["Finished one."]],
    ["the user stops it during a reply", typeMessage("/workflow stop"), ["Typed it."]],
  ])("should say so before the next request when %s", async (_case, toolCall, results) => {
    const { getShortRequests } = await createTextProject()
    const requests = await getShortRequests(["/workflow start one", "Hi"], { replies: [[toolCall]] })

    expect(requests.at(-1)).toStrictEqual(["[prompt]", "[Plan]", "Hi", ...results, "[stop]"])
  })

  it("should say so when another session finishes the workflow", async () => {
    const { getShortRequests, writeProgress } = await createTextProject()
    const requests = await getShortRequests(["/workflow start one", "Hi", "Bye"], {
      replies: [
        async () => {
          await writeProgress("one", [{ name: "Plan", done: true, current: false }])
          return []
        },
      ],
    })

    expect(requests.at(-1)).toStrictEqual(["[prompt]", "[Plan]", "Hi", "Done.", "[stop]", "Bye"])
  })

  it("should add both texts again when the user switches to another workflow", async () => {
    const { getRequests, writeConfig } = await createProject()
    await writeConfig(STAGES, "Ask me first.")
    const requests = await getRequests(["/workflow start one", "/workflow start two", "Hi"])
    const firstLines = requests.at(-1)?.map((text) => text.split("\n").at(0))

    expect(firstLines).toStrictEqual([
      'For every stage of the workflow "one":',
      'Workflow "one", now at Plan.',
      'For every stage of the workflow "two":',
      'Workflow "two", now at Plan.',
      "Hi",
    ])
  })
})

describe("compacting", () => {
  it("should add both texts again when it happens between replies", async () => {
    const { compactAt, getShortRequests } = await createTextProject()
    await compactAt(COMPACT_TOKENS)
    const requests = await getShortRequests(["/workflow start one", LONG_MESSAGE, "Hi", "Bye"])

    expect(requests.slice(-2)).toStrictEqual([
      ["[summary]", "Done.", "[prompt]", "[Plan]", "Hi"],
      ["[summary]", "Done.", "[prompt]", "[Plan]", "Hi", "Done.", "Bye"],
    ])
  })

  it("should add them to the next request when it happens in the middle of a reply, and keep them", async () => {
    const { compactAt, getShortRequests } = await createTextProject()
    await compactAt(COMPACT_TOKENS)
    const requests = await getShortRequests(["/workflow start one", LONG_MESSAGE, "Bye"], {
      replies: [[echo("first")], [echo("second")]],
    })

    expect(requests).toStrictEqual([
      ["[prompt]", "[Plan]", "long"],
      ["[summary]", "first", "[prompt]", "[Plan]"],
      ["[summary]", "first", "second", "[prompt]", "[Plan]"],
      ["[summary]", "first", "second", "[prompt]", "[Plan]", "Done.", "Bye"],
    ])
  })

  it("should say that the workflow has stopped even when the user compacts right after", async () => {
    const { compactAt, getShortRequests } = await createTextProject()
    await compactAt(COMPACT_TOKENS)
    const requests = await getShortRequests(["/workflow start one", "Hi", "/workflow stop", "/compact-now", "Bye"])

    expect(requests.at(-1)).toStrictEqual(["[summary]", "[stop]", "Bye"])
  })

  it("should say once that the workflow has stopped when the user compacts right before", async () => {
    const { compactAt, getShortRequests } = await createTextProject()
    await compactAt(COMPACT_TOKENS)
    const requests = await getShortRequests([
      "/workflow start one",
      "Hi",
      "/compact-now",
      "/workflow stop",
      "Bye",
      "Bye again",
    ])

    expect(requests.at(-1)).toStrictEqual(["[summary]", "Done.", "[stop]", "Bye", "Done.", "Bye again"])
  })
})
