import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import type { ExtensionAPI, ExtensionContext, SessionEntry } from "@earendil-works/pi-coding-agent"
import { parseSkillBlock } from "@earendil-works/pi-coding-agent"

/** How much the context grows before `/learn` runs by itself. */
const LEARN_TOKEN_LIMIT = 200_000
const LEARN_MESSAGE_TYPE = "learn"

interface BriefPaths {
  conversationPath: string
  sessionFile: string | undefined
  projectDir: string
}

/** Builds the instructions for the subagent that looks back over the conversation. */
const buildBrief = (paths: BriefPaths) => {
  const { conversationPath, sessionFile, projectDir } = paths
  const sessionNote = sessionFile
    ? `The full session, with tool output, is in \`${sessionFile}\`. It's huge, so search it and never read it whole.`
    : "The full session wasn't saved."

  return `# Look back over a session

A developer worked with a coding agent. Find the preferences behind the decisions they made, so they don't have to explain them again. You only suggest. Don't create or edit any files, and don't start subagents.

## Read these first, all the way through

1. \`${conversationPath}\`: the conversation to look back over. Tool output is left out. To see what a change looked like, check the project's git history and diff. ${sessionNote}
2. \`~/.pi/agent/AGENTS.md\`: the developer's global instructions.
3. Every \`SKILL.md\` under \`~/.pi/agent/skills\`: the developer's own skills.
4. The \`AGENTS.md\` of the project in \`${projectDir}\`, if it has one.

## What to look for

Go through every message from the developer. Look for where they asked for something to be done differently, pushed back, corrected a name or a structure, or picked one option over another. When the same code was reworked several times, list every round first, with what it fixed and why, and treat each one as its own candidate.

For each one, ask which general rule would have led to the right result the first time. Suggest it only when all of these are true:

- The developer asked for it, agreed with it, or kept the change it came from. In someone else's project, the team's conventions don't count.
- It would change what an agent does in a later session. Leave out what a good agent does anyway, and one-off fixes like a single rename or the wording of a comment.
- The files above don't already say it. When a rule was there but wasn't followed, suggest a change only if its wording is the reason.

## Where each one goes

- **One of the developer's own skills:** how to do one kind of work in any project, like writing TypeScript.
- **The global \`AGENTS.md\`:** how the developer likes to work, whatever the language or project.
- **The project's \`AGENTS.md\`:** a decision, rule, or gotcha that only matters in this project and isn't written down yet.

Never suggest a change to any other skill, because updates overwrite those. For a skill or the global file, take out every detail of the project, so the rule makes sense to someone who never saw it.

These files load into later sessions, so every line has a cost. Reword, merge, or remove an existing rule when that works, and add a new one only when nothing there is close. Match the wording and format of the rules around it.

## What to report

List every suggestion that passes, with the most useful first. Don't merge separate lessons into one, and don't pad the list. For each, give:

- **What happened:** one or two plain sentences, with the developer's own words when they help.
- **Where:** the file's full path and the section.
- **Change:** the exact new text. For a change to an existing rule, give the exact old text too.

If nothing is worth saving, reply with only "Nothing worth saving."
`
}

/** Builds the instructions for Pi itself, which stay out of sight. */
const buildInstructions = (briefPath: string, ctx: ExtensionContext) => {
  const model = ctx.model ? `, \`model: "${ctx.model.provider}/${ctx.model.id}"\`` : ""

  return `Run \`/learn\`: look back over this session for preferences worth saving. I pick what gets saved, so don't write anything before I answer.

1. Start one \`delegate\` subagent with \`async: false\`, \`context: "fresh"\`${model}, and exactly this task: "Read ${briefPath} and do what it says." Wait for its report. If it fails for good, tell me and stop there.
2. If nothing is worth saving, say so in one short line and stop there.
3. Otherwise, ask me which ones to keep with \`ask_user_question\`, using multi-select. I can't see the report, so each option has to stand alone. A question holds two to four options, so split them over as many questions as it takes. When there's only one suggestion, add a "Skip it" option.
   - **Label:** its number and a few words.
   - **Description:** what happened in one sentence, which file and section it goes in, and the complete new text, word for word. For a rule that gets reworded, name it by its first few words and say what changes. For one that gets merged or removed, include its full old text.
4. Write only the ones I pick, with any changes I ask for. Then list what you changed, one line each. Don't commit.`
}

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
  return content.flatMap(({ type, text }) => (type === "text" && text ? [text] : [])).join("\n")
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
  if (message.role === "toolResult" && message.toolName === "ask_user_question")
    return toTagged("developer-answers", toText(message.content))
  return []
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

const startLearn = async (pi: ExtensionAPI, ctx: ExtensionContext) => {
  const conversation = buildConversation(ctx.sessionManager.getBranch())
  if (!conversation) {
    ctx.ui.notify("Nothing new since the last /learn", "info")
    return
  }

  const dir = await mkdtemp(path.join(tmpdir(), "pi-learn-"))
  const conversationPath = path.join(dir, "conversation.md")
  const briefPath = path.join(dir, "brief.md")
  const sessionFile = ctx.sessionManager.getSessionFile()
  // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
  await writeFile(conversationPath, conversation)
  // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
  await writeFile(briefPath, buildBrief({ conversationPath, sessionFile, projectDir: ctx.cwd }))

  ctx.ui.notify("Looking back over the session for anything worth saving", "info")
  // This message also marks where the next `/learn` starts.
  pi.sendMessage(
    { customType: LEARN_MESSAGE_TYPE, content: buildInstructions(briefPath, ctx), display: false },
    { triggerTurn: true, deliverAs: "followUp" },
  )
}

const learnExtension = (pi: ExtensionAPI) => {
  let isRequested = false

  pi.registerCommand("learn", {
    description: "Suggest preferences from this session to save to a skill or AGENTS.md",
    handler: async (_args, ctx) => {
      if (ctx.mode !== "tui") return
      if (ctx.isIdle()) {
        await startLearn(pi, ctx)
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
    await startLearn(pi, ctx)
  })
}

export default learnExtension
