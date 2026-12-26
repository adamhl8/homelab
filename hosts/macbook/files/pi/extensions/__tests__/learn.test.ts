import { describe, expect, it, setSystemTime } from "bun:test"
import { rm } from "node:fs/promises"
import path from "node:path"

import type { ExtensionAPI, ToolResultEventResult } from "@earendil-works/pi-coding-agent"
import { getAgentDir, SessionManager } from "@earendil-works/pi-coding-agent"
import type { Component } from "@earendil-works/pi-tui"
import { KeybindingsManager, TUI_KEYBINDINGS } from "@earendil-works/pi-tui"
import bun from "bun"

import learnExtension, { buildConversation, countNewTokens } from "#hosts/macbook/files/pi/extensions/learn.ts"
import { buildPicksResult, isPicksResult } from "#hosts/macbook/files/pi/extensions/learn/instructions.ts"
import type { Suggestion } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"

const COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 }
const BRIEF_PATH = /Read (?<file>\S+brief\.md)/v
const SKILL_MESSAGE = `<skill name="typescript" location="/skills/typescript/SKILL.md">
Use arrow functions.
</skill>`

const DOWN = "\u001B[B"
const SPACE = " "
const ENTER = "\r"

const buildSuggestion = (title: string): Suggestion => ({
  title,
  reason: `Reason for ${title}.`,
  file: "/project/AGENTS.md",
  section: "Comments",
  oldTexts: [],
  newText: `Text for ${title}.`,
})

const FIRST = buildSuggestion("First")
const SECOND = buildSuggestion("Second")
const THIRD = buildSuggestion("Third")

/** Builds a real in-memory session, one entry per call. */
const createSession = () => {
  const session = SessionManager.inMemory()
  const say = (text: string) => session.appendMessage({ role: "user", content: text, timestamp: 0 })
  const reply = (text: string, totalTokens: number, stopReason: "stop" | "aborted" | "error" = "stop") =>
    session.appendMessage({
      role: "assistant",
      content: [
        { type: "thinking", thinking: "Hidden thoughts" },
        { type: "text", text },
      ],
      api: "anthropic-messages",
      provider: "anthropic",
      model: "claude-opus-5-6",
      usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens, cost: COST },
      stopReason,
      timestamp: 0,
    })
  const returnFromTool = (toolName: string, text: string) =>
    session.appendMessage({
      role: "toolResult",
      toolCallId: "call",
      toolName,
      content: [{ type: "text", text }],
      isError: false,
      timestamp: 0,
    })
  const compact = () => session.appendCompaction("The summary", session.getLeafId() ?? "", 0)
  const learn = () => session.appendCustomMessageEntry("learn", "The instructions", false)
  return { session, say, reply, returnFromTool, compact, learn, getEntries: () => session.getBranch() }
}

describe("countNewTokens", () => {
  it("should add up how much the context grew after the first reply", () => {
    const session = createSession()
    session.reply("One", 40_000)
    session.reply("Two", 90_000)
    session.reply("Three", 100_000)

    expect(countNewTokens(session.getEntries())).toBe(60_000)
  })

  it("should keep counting across a compaction", () => {
    const session = createSession()
    session.reply("One", 40_000)
    session.reply("Two", 100_000)
    session.compact()
    session.reply("Three", 50_000)
    session.reply("Four", 70_000)

    expect(countNewTokens(session.getEntries())).toBe(80_000)
  })

  it("should start over at the last /learn", () => {
    const session = createSession()
    session.reply("One", 40_000)
    session.reply("Two", 300_000)
    session.learn()
    session.reply("Nothing worth saving", 300_000)
    session.reply("Three", 310_000)

    expect(countNewTokens(session.getEntries())).toBe(10_000)
  })

  it("should keep counting from before a /learn that failed", () => {
    const session = createSession()
    session.reply("One", 40_000)
    session.reply("Two", 300_000)
    session.learn()
    session.reply("", 0, "error")

    expect(countNewTokens(session.getEntries())).toBe(260_000)
  })

  it("should ignore a reply that failed before it used any tokens", () => {
    const session = createSession()
    session.reply("One", 40_000)
    session.reply("", 0)
    session.reply("Two", 50_000)

    expect(countNewTokens(session.getEntries())).toBe(10_000)
  })
})

describe("buildConversation", () => {
  it("should hold the messages, replies, and dialog answers in order", () => {
    const session = createSession()
    session.say("Split this up")
    session.reply("Which way?", 1)
    session.returnFromTool("ask_user_question", "By stage")
    session.reply("Done", 2)

    expect(buildConversation(session.getEntries())).toBe(
      [
        "<developer>\nSplit this up\n</developer>",
        "<agent>\nWhich way?\n</agent>",
        "<developer-answers>\nBy stage\n</developer-answers>",
        "<agent>\nDone\n</agent>",
      ].join("\n\n"),
    )
  })

  it("should leave out the output of other tools", () => {
    const session = createSession()
    session.say("List the files")
    session.returnFromTool("bash", "total 0")

    expect(buildConversation(session.getEntries())).toBe("<developer>\nList the files\n</developer>")
  })

  it("should replace a skill's text with its command", () => {
    const session = createSession()
    session.say(`${SKILL_MESSAGE}\n\nCheck the diff`)
    session.say(SKILL_MESSAGE)

    expect(buildConversation(session.getEntries())).toBe(
      [
        "<developer>\n/skill:typescript Check the diff\n</developer>",
        "<developer>\n/skill:typescript\n</developer>",
      ].join("\n\n"),
    )
  })

  it("should start after the last /learn, and include what was compacted", () => {
    const session = createSession()
    session.say("Old")
    session.learn()
    session.reply("Nothing worth saving", 1)
    session.say("New")
    session.compact()
    session.say("Newest")

    expect(buildConversation(session.getEntries())).toBe(
      [
        "<agent>\nNothing worth saving\n</agent>",
        "<developer>\nNew\n</developer>",
        "<developer>\nNewest\n</developer>",
      ].join("\n\n"),
    )
  })
})

describe("buildConversation after a /learn", () => {
  it("should include what a /learn suggested and which ones were picked", () => {
    const session = createSession()
    const picksResult = buildPicksResult([FIRST, SECOND], [SECOND], "/tmp/suggestions.json")
    session.learn()
    session.returnFromTool("subagent", picksResult)
    session.reply("Saved it", 1)
    session.say("New")

    expect(buildConversation(session.getEntries())).toBe(
      [
        `<developer-answers>\n${picksResult}\n</developer-answers>`,
        "<agent>\nSaved it\n</agent>",
        "<developer>\nNew\n</developer>",
      ].join("\n\n"),
    )
  })

  it("should leave out the output of other subagents", () => {
    const session = createSession()
    session.say("Review this")
    session.returnFromTool("subagent", "The review")

    expect(buildConversation(session.getEntries())).toBe("<developer>\nReview this\n</developer>")
  })

  it("should include what a failed /learn was meant to cover", () => {
    const session = createSession()
    session.say("Split this up")
    session.learn()
    session.reply("", 0, "error")

    expect(buildConversation(session.getEntries())).toBe("<developer>\nSplit this up\n</developer>")
  })

  it("should skip what a /learn stopped with Escape covered", () => {
    const session = createSession()
    session.say("Split this up")
    session.learn()
    session.reply("", 0, "aborted")

    expect(buildConversation(session.getEntries())).toBe("")
  })

  it("should be empty when the developer said nothing new", () => {
    const session = createSession()
    session.say("Split this up")
    session.learn()
    session.reply("Nothing worth saving", 1)

    expect(buildConversation(session.getEntries())).toBe("")
  })
})

type Handler = (...args: unknown[]) => Promise<unknown>

// oxlint-disable-next-line max-params - Pi calls it with these four
type CreateScreen = (tui: unknown, theme: unknown, keybindings: unknown, done: (value: unknown) => void) => Component

interface SubagentRun {
  toolName?: string
  task?: string
  suggestions?: string
  details?: unknown
  isError?: boolean
  keys?: string[]
}

/** Loads the extension with a stand-in for Pi that records what it sends, because only a running Pi has the real one. */
const loadExtension = (mode: "tui" | "print" = "tui") => {
  const session = createSession()
  const sent: string[] = []
  const handlers = new Map<string, Handler>()
  const state = { isIdle: true, screenCount: 0, screenOptions: undefined as unknown, keys: [] as string[] }
  /** Opens the real screen and presses the keys. */
  const showScreen = async (createScreen: CreateScreen, screenOptions: unknown) => {
    state.screenCount += 1
    state.screenOptions = screenOptions
    const { promise, resolve } = Promise.withResolvers<unknown>()
    const tui = {
      terminal: { rows: 40 },
      requestRender: () => {
        /* empty */
      },
    }
    const theme = { fg: (_color: string, text: string) => text, bold: (text: string) => text }
    const screen = createScreen(tui, theme, new KeybindingsManager(TUI_KEYBINDINGS), resolve)
    // The checklist ignores Space and Enter right after it opens.
    setSystemTime(Date.now() + 1000)
    for (const key of state.keys) {
      screen.render(80)
      screen.handleInput?.(key)
    }
    setSystemTime()
    return promise
  }
  const pi = {
    on: (name: string, handler: Handler) => handlers.set(name, handler),
    registerCommand: (name: string, command: { handler: Handler }) => handlers.set(name, command.handler),
    sendMessage: ({ content }: { content: string }) => sent.push(content),
  }
  const ctx = {
    mode,
    cwd: "/project",
    isIdle: () => state.isIdle,
    sessionManager: session.session,
    ui: {
      custom: showScreen,
      notify: () => {
        /* empty */
      },
    },
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion - The stand-in has only what the extension uses
  learnExtension(pi as unknown as ExtensionAPI)

  const typeLearn = async (isIdle: boolean) => {
    state.isIdle = isIdle
    await handlers.get("learn")?.("", ctx)
  }
  const settle = async (aborted = false) => handlers.get("agent_settled")?.({ type: "agent_settled", aborted }, ctx)
  const getBriefPath = () => BRIEF_PATH.exec(sent.at(-1) ?? "")?.groups?.["file"] ?? ""
  const getSuggestionsPath = () => path.join(path.dirname(getBriefPath()), "suggestions.json")
  /** Plays the subagent's part, and returns the text blocks Pi gets, or `undefined` when they stay as they were. */
  const finishSubagent = async (run: SubagentRun = {}) => {
    const { toolName = "subagent", task, suggestions, details, isError = false, keys = [] } = run
    state.keys = keys
    if (suggestions !== undefined) await bun.write(getSuggestionsPath(), suggestions)
    const event = {
      type: "tool_result",
      toolName,
      input: { task: task ?? `Read ${getBriefPath()} and do what it says.` },
      content: [{ type: "text", text: "Done." }],
      details,
      isError,
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion - The handler map drops each event's own result type
    const result = (await handlers.get("tool_result")?.(event, ctx)) as ToolResultEventResult | undefined
    return result?.content?.map((block) => (block.type === "text" ? block.text : ""))
  }
  const removeTempFiles = async () => {
    const dirs = sent.flatMap((content) => {
      const briefPath = BRIEF_PATH.exec(content)?.groups?.["file"]
      return briefPath ? [path.dirname(briefPath)] : []
    })
    await Promise.all(dirs.map(async (dir) => rm(dir, { recursive: true })))
  }
  return { ...session, sent, state, typeLearn, settle, getSuggestionsPath, finishSubagent, removeTempFiles }
}

const startLearn = async () => {
  const pi = loadExtension()
  pi.say("Split this up")
  pi.reply("Done", 1)
  await pi.typeLearn(true)
  return pi
}

describe("learnExtension", () => {
  it("should run by itself once enough has built up", async () => {
    const pi = loadExtension()
    pi.say("Split this up")
    pi.reply("One", 40_000)
    pi.reply("Two", 239_000)
    await pi.settle()

    expect(pi.sent).toHaveLength(0)

    pi.reply("Three", 240_000)
    await pi.settle()

    expect(pi.sent).toHaveLength(1)

    await pi.removeTempFiles()
  })

  it("should wait for a finished reply when the current one is stopped or fails", async () => {
    const pi = loadExtension()
    pi.say("Split this up")
    await pi.typeLearn(false)
    pi.reply("", 0, "aborted")
    await pi.settle(true)
    pi.reply("", 0, "error")
    await pi.settle()

    expect(pi.sent).toHaveLength(0)

    pi.reply("Done", 1)
    await pi.settle()

    expect(pi.sent).toHaveLength(1)

    await pi.removeTempFiles()
  })

  it("should do nothing outside the terminal", async () => {
    const pi = loadExtension("print")
    pi.say("Split this up")
    pi.reply("Done", 1)
    await pi.typeLearn(true)

    expect(pi.sent).toHaveLength(0)
  })
})

describe("picking suggestions", () => {
  it("should give Pi only the picked suggestions in full", async () => {
    const pi = await startLearn()
    const suggestions = JSON.stringify([FIRST, SECOND, THIRD])
    const [text = "", ...otherTexts] = (await pi.finishSubagent({ suggestions, keys: [DOWN, SPACE, ENTER] })) ?? []

    expect(otherTexts).toHaveLength(0)
    expect(text).toContain("Text for Second.")
    expect(text).toContain("- First\n- Third")
    expect(text).not.toContain("Text for First.")
    expect(text).not.toContain("Text for Third.")
    expect(pi.state.screenOptions).toMatchObject({ blocked: { kind: "question" } })

    await pi.removeTempFiles()
  })

  it("should list a global suggestion before the project's", async () => {
    const pi = await startLearn()
    const globalSuggestion = { ...SECOND, file: path.join(getAgentDir(), "AGENTS.md") }
    const suggestions = JSON.stringify([FIRST, globalSuggestion])
    const [text = ""] = (await pi.finishSubagent({ suggestions, keys: [SPACE, ENTER] })) ?? []

    expect(text).toContain("Text for Second.")
    expect(text).toContain("Turned down:\n- First")

    await pi.removeTempFiles()
  })

  it("should tell Pi to stop when nothing is picked, and where the suggestions are", async () => {
    const pi = await startLearn()
    const [text = ""] = (await pi.finishSubagent({ suggestions: JSON.stringify([FIRST]), keys: [ENTER] })) ?? []

    expect(text).toContain('Reply with only "Nothing saved."')
    expect(text).toContain(pi.getSuggestionsPath())
    expect(isPicksResult(text)).toBe(true)

    await pi.removeTempFiles()
  })

  it("should not open the checklist when nothing is worth saving", async () => {
    const pi = await startLearn()
    const texts = await pi.finishSubagent({ suggestions: "[]" })

    expect(texts?.join("")).toContain("Nothing was worth saving")
    expect(pi.state.screenCount).toBe(0)

    await pi.removeTempFiles()
  })

  it.each([
    { problem: "missing", suggestions: undefined },
    { problem: "not JSON", suggestions: "not json" },
  ])("should ask for another try when the suggestions are $problem", async ({ suggestions }) => {
    const pi = await startLearn()
    const texts = await pi.finishSubagent(suggestions === undefined ? {} : { suggestions })

    expect(texts?.[0]).toBe("Done.")
    expect(texts?.[1]).toContain("Run the subagent once more")
    expect(pi.state.screenCount).toBe(0)

    await pi.finishSubagent({ suggestions: JSON.stringify([FIRST]), keys: [ENTER] })

    expect(pi.state.screenCount).toBe(1)

    await pi.removeTempFiles()
  })

  it("should ask for another try only once", async () => {
    const pi = await startLearn()
    await pi.finishSubagent()
    const texts = await pi.finishSubagent()

    expect(texts?.[0]).toBe("Done.")
    expect(texts?.[1]).toContain("Tell me and stop")
    expect(texts?.[1]).not.toContain("once more")

    await pi.removeTempFiles()
  })

  it.each(["detached", "interrupted"])("should leave the result of a subagent that's %s alone", async (status) => {
    const pi = await startLearn()

    expect(await pi.finishSubagent({ details: { mode: "single", results: [{ [status]: true }] } })).toBeUndefined()

    await pi.removeTempFiles()
  })

  it("should still open the checklist when a second /learn had nothing new to look back over", async () => {
    const pi = await startLearn()
    pi.learn()
    pi.reply("", 0, "aborted")
    await pi.typeLearn(true)

    expect(pi.sent).toHaveLength(1)

    await pi.finishSubagent({ suggestions: JSON.stringify([FIRST]), keys: [ENTER] })

    expect(pi.state.screenCount).toBe(1)

    await pi.removeTempFiles()
  })

  it("should leave other results alone", async () => {
    const pi = await startLearn()
    const suggestions = JSON.stringify([FIRST])

    expect(await pi.finishSubagent({ suggestions, task: "Review this" })).toBeUndefined()
    expect(await pi.finishSubagent({ suggestions, toolName: "bash" })).toBeUndefined()
    expect(await pi.finishSubagent({ suggestions, isError: true })).toBeUndefined()
    expect(pi.state.screenCount).toBe(0)

    await pi.finishSubagent({ suggestions, keys: [ENTER] })

    expect(await pi.finishSubagent({ suggestions })).toBeUndefined()
    expect(pi.state.screenCount).toBe(1)

    await pi.removeTempFiles()
  })
})
