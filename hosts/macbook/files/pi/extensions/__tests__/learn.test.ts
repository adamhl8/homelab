import { describe, expect, it } from "bun:test"
import { rm } from "node:fs/promises"
import path from "node:path"

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent"
import { SessionManager } from "@earendil-works/pi-coding-agent"

import learnExtension, { buildConversation, countNewTokens } from "#hosts/macbook/files/pi/extensions/learn.ts"

const COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 }
const BRIEF_PATH = /Read (?<file>\S+brief\.md)/v
const SKILL_MESSAGE = `<skill name="typescript" location="/skills/typescript/SKILL.md">
Use arrow functions.
</skill>`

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

/** Loads the extension with a stand-in for Pi that records what it sends, because only a running Pi has the real one. */
const loadExtension = (mode: "tui" | "print" = "tui") => {
  const session = createSession()
  const sent: string[] = []
  const handlers = new Map<string, (...args: unknown[]) => Promise<void>>()
  const state = { isIdle: true }
  const pi = {
    on: (name: string, handler: (...args: unknown[]) => Promise<void>) => handlers.set(name, handler),
    registerCommand: (name: string, command: { handler: (...args: unknown[]) => Promise<void> }) =>
      handlers.set(name, command.handler),
    sendMessage: ({ content }: { content: string }) => sent.push(content),
  }
  const ctx = {
    mode,
    cwd: "/project",
    isIdle: () => state.isIdle,
    sessionManager: session.session,
    ui: {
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
  const removeTempFiles = async () => {
    const dirs = sent.flatMap((content) => {
      const briefPath = BRIEF_PATH.exec(content)?.groups?.["file"]
      return briefPath ? [path.dirname(briefPath)] : []
    })
    await Promise.all(dirs.map(async (dir) => rm(dir, { recursive: true })))
  }
  return { ...session, sent, typeLearn, settle, removeTempFiles }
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
