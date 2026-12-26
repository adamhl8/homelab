import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import type {
  ExtensionAPI,
  ExtensionContext,
  SessionEntry,
  ToolResultEvent,
  ToolResultEventResult,
} from "@earendil-works/pi-coding-agent"
import { parseSkillBlock } from "@earendil-works/pi-coding-agent"
import { type } from "arktype"
import { isErr, messageChain } from "ts-explicit-errors"

import { createChecklist } from "#hosts/macbook/files/pi/extensions/learn/checklist.ts"
import type { LearnPaths } from "#hosts/macbook/files/pi/extensions/learn/instructions.ts"
import {
  buildBrief,
  buildFailureNote,
  buildInstructions,
  buildPicksResult,
  isPicksResult,
  NO_SUGGESTIONS_RESULT,
} from "#hosts/macbook/files/pi/extensions/learn/instructions.ts"
import type { Suggestion, SuggestionGroup } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"
import { groupSuggestions, loadSuggestions } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"

/** How much the context grows before `/learn` runs by itself. */
const LEARN_TOKEN_LIMIT = 200_000
const LEARN_MESSAGE_TYPE = "learn"

const isLearnMessage = (entry: SessionEntry) =>
  entry.type === "custom_message" && entry.customType === LEARN_MESSAGE_TYPE

const isUserMessage = (entry: SessionEntry) => entry.type === "message" && entry.message.role === "user"

const findLastStopReason = (entries: SessionEntry[]) => {
  const stopReasons = entries.flatMap((entry) =>
    entry.type === "message" && entry.message.role === "assistant" ? [entry.message.stopReason] : [],
  )
  return stopReasons.at(-1)
}

/** Finds the last `/learn` that ran, or -1. One that failed doesn't count, so the next one covers the same work. */
const findLastLearn = (entries: SessionEntry[]) =>
  entries.findLastIndex((entry, index) => {
    if (!isLearnMessage(entry)) return false
    const laterEntries = entries.slice(index + 1)
    const nextUserIndex = laterEntries.findIndex(isUserMessage)
    const learnRun = nextUserIndex === -1 ? laterEntries : laterEntries.slice(0, nextUserIndex)
    const stopReason = findLastStopReason(learnRun)
    return stopReason !== undefined && stopReason !== "error"
  })

/**
 * Adds up how much the context has grown since the last `/learn`. Compaction shrinks the context, so the first reply
 * after one only sets the size to measure from.
 */
export const countNewTokens = (entries: SessionEntry[]): number => {
  const lastLearnIndex = findLastLearn(entries)
  let newTokens = 0
  let contextSize: number | undefined
  for (const [index, entry] of entries.entries()) {
    if (index === lastLearnIndex) newTokens = 0
    if (entry.type === "compaction") contextSize = undefined
    if (entry.type !== "message" || entry.message.role !== "assistant") continue

    // A reply that failed or was stopped early can report no tokens.
    const { totalTokens } = entry.message.usage
    if (totalTokens === 0) continue
    newTokens += Math.max(0, totalTokens - (contextSize ?? totalTokens))
    contextSize = totalTokens
  }
  return newTokens
}

const toText = (content: string | readonly { type: string; text?: string }[]) => {
  if (typeof content === "string") return content
  return content.flatMap((block) => (block.type === "text" && block.text ? [block.text] : [])).join("\n")
}

/** Swaps the skill text that Pi puts in a message for the command that loaded it. */
const collapseSkill = (text: string) => {
  const skill = parseSkillBlock(text)
  return skill ? `/skill:${skill.name} ${skill.userMessage ?? ""}`.trim() : text
}

const toTagged = (tag: string, text: string) => (text.trim() ? [`<${tag}>\n${text.trim()}\n</${tag}>`] : [])

const formatEntry = (entry: SessionEntry): string[] => {
  if (entry.type !== "message") return []
  const { message } = entry
  if (message.role === "user") return toTagged("developer", collapseSkill(toText(message.content)))
  if (message.role === "assistant") return toTagged("agent", toText(message.content))
  if (message.role !== "toolResult") return []

  const text = toText(message.content)
  const isAnswer = message.toolName === "ask_user_question" || (message.toolName === "subagent" && isPicksResult(text))
  return isAnswer ? toTagged("developer-answers", text) : []
}

/**
 * Builds the text of the conversation since the last `/learn`, without tool output. It's empty when the developer
 * hasn't said anything since.
 */
export const buildConversation = (entries: SessionEntry[]): string => {
  const newEntries = entries.slice(findLastLearn(entries) + 1)
  if (!newEntries.some(isUserMessage)) return ""
  return newEntries.flatMap(formatEntry).join("\n\n")
}

/** Returns the paths of the `/learn` it started, or `undefined` when there's nothing to look back over. */
const startLearn = async (pi: ExtensionAPI, ctx: ExtensionContext): Promise<LearnPaths | undefined> => {
  const conversation = buildConversation(ctx.sessionManager.getBranch())
  if (!conversation) {
    ctx.ui.notify("Nothing new since the last /learn", "info")
    return
  }

  const dir = await mkdtemp(path.join(tmpdir(), "pi-learn-"))
  const paths: LearnPaths = {
    briefPath: path.join(dir, "brief.md"),
    conversationPath: path.join(dir, "conversation.md"),
    suggestionsPath: path.join(dir, "suggestions.json"),
    sessionFile: ctx.sessionManager.getSessionFile(),
    projectDir: ctx.cwd,
  }
  // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
  await writeFile(paths.conversationPath, conversation)
  // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
  await writeFile(paths.briefPath, buildBrief(paths))

  ctx.ui.notify("Looking back over the session for anything worth saving", "info")
  // This message also marks where the next `/learn` starts.
  pi.sendMessage(
    { customType: LEARN_MESSAGE_TYPE, content: buildInstructions(paths.briefPath, ctx.model), display: false },
    { triggerTurn: true, deliverAs: "followUp" },
  )
  return paths
}

const unfinishedDetailsSchema = type({
  results: type({ detached: "true" }).or({ interrupted: "true" }).array().atLeastLength(1),
})

/** Checks for a subagent that was detached or paused, which `pi-subagents` doesn't report as an error. */
const isUnfinished = (event: ToolResultEvent) => unfinishedDetailsSchema.allows(event.details)

const isLearnResult = (event: ToolResultEvent, briefPath: string) => {
  const { task } = event.input
  return event.toolName === "subagent" && !event.isError && typeof task === "string" && task.includes(briefPath)
}

const pickSuggestions = async (ctx: ExtensionContext, groups: SuggestionGroup[]) =>
  ctx.ui.custom<Suggestion[]>(
    // oxlint-disable-next-line max-params - Pi calls it with these four
    (tui, theme, keybindings, done) => createChecklist({ tui, theme, keybindings }, groups, done),
    { blocked: { kind: "question", message: "Pick what /learn saves" } },
  )

const toResult = (text: string): ToolResultEventResult => ({ content: [{ type: "text", text }] })

const learnExtension = (pi: ExtensionAPI) => {
  let isRequested = false
  /** The `/learn` whose suggestions haven't come in yet. */
  let pendingLearn: { paths: LearnPaths; canRetry: boolean } | undefined

  const runLearn = async (ctx: ExtensionContext) => {
    const paths = await startLearn(pi, ctx)
    // Keep the pending one when there's nothing new, because its subagent can still be run again.
    if (paths) pendingLearn = { paths, canRetry: true }
  }

  pi.registerCommand("learn", {
    description: "Suggest preferences from this session to save to a skill or AGENTS.md",
    handler: async (_args, ctx) => {
      if (ctx.mode !== "tui") return
      if (ctx.isIdle()) {
        await runLearn(ctx)
        return
      }
      isRequested = true
      ctx.ui.notify("/learn will run once Pi finishes a reply", "info")
    },
  })

  pi.on("agent_settled", async (event, ctx) => {
    if (ctx.mode !== "tui" || event.aborted) return
    const entries = ctx.sessionManager.getBranch()
    // `/learn` would fail the same way after an error like a usage limit.
    if (findLastStopReason(entries) !== "stop") return
    if (!isRequested && countNewTokens(entries) < LEARN_TOKEN_LIMIT) return

    isRequested = false
    await runLearn(ctx)
  })

  // Shows the checklist before Pi sees the subagent's result, and gives Pi the picks in its place.
  pi.on("tool_result", async (event, ctx) => {
    if (!pendingLearn || !isLearnResult(event, pendingLearn.paths.briefPath) || isUnfinished(event)) return
    const { paths, canRetry } = pendingLearn
    const { suggestionsPath } = paths

    const suggestions = await loadSuggestions(suggestionsPath)
    if (isErr(suggestions)) {
      pendingLearn = { paths, canRetry: false }
      // Keep what the subagent said, because it can explain why the file is missing.
      const failureNote = buildFailureNote(messageChain(suggestions), canRetry)
      return { content: [...event.content, { type: "text", text: failureNote }] }
    }

    pendingLearn = undefined
    if (suggestions.length === 0) return toResult(NO_SUGGESTIONS_RESULT)
    const groups = await groupSuggestions(suggestions)
    const picks = await pickSuggestions(ctx, groups)
    return toResult(buildPicksResult(suggestions, picks, suggestionsPath))
  })
}

export default learnExtension
