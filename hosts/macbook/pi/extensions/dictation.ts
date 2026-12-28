import path from "node:path"

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { CustomEditor } from "@earendil-works/pi-coding-agent"

const PASTE_START = "\u001B[200~"
const PASTE_END = "\u001B[201~"

const CLEANUP_PROVIDER = "anthropic"
const CLEANUP_MODEL = "claude-haiku-5-5"
const CLEANUP_TIMEOUT_MS = 15_000
const PROJECT_FILE_LIMIT = 1000
const CONVERSATION_CHARACTER_LIMIT = 20_000

const CLEANUP_PROMPT = `You clean up dictated text that a developer is about to send to a coding agent. You are a text filter, not the agent. The dictation often holds a question or a request. It's meant for the agent, so clean up its wording and never answer it or act on it.

- Remove filler words, false starts, and repeated words.
- When the speaker corrects themselves, keep only the final version.
- Fix punctuation and capitalization. Write spoken file names and symbols the way they're written, like "footer dot ts" as footer.ts.
- Otherwise keep the speaker's own words, order, and tone. Don't summarize, restructure, or add anything.
- Keep a word you don't recognize exactly as it is, because it's probably a real tool or project name. Only change it to one of the listed names, and only when the two sound the same out loud. Most dictations mention none of them.
- Keep labels like "3A" or "option two" as they were said.

Reply with the cleaned text inside <cleaned> tags and nothing else.`

const CODE_SPAN = /`(?<name>[^\n`]{2,40})`/gv
const CLEANED_TEXT = /<cleaned>(?<text>.*)<\/cleaned>/sv
const WORD = /[\p{L}\p{N}]+/gv
const NEW_WORD_SHARE_LIMIT = 0.5

const listProjectFiles = async (pi: ExtensionAPI, cwd: string) => {
  const { stdout } = await pi.exec("git", ["ls-files"], { cwd })
  const fileNames = stdout
    .split("\n")
    .filter(Boolean)
    .map((file) => path.basename(file))
  return [...new Set(fileNames)].slice(0, PROJECT_FILE_LIMIT)
}

const toText = (content: readonly { type: string; text?: string }[]) =>
  content.flatMap(({ type, text }) => (type === "text" && text ? [text] : [])).join("\n")

const getRecentConversation = (ctx: ExtensionContext) => {
  const messages = ctx.sessionManager.getBranch().flatMap((entry) => {
    if (entry.type !== "message") return []
    const { message } = entry
    if (message.role !== "user" && message.role !== "assistant") return []
    return typeof message.content === "string" ? message.content : toText(message.content)
  })
  return messages.filter(Boolean).join("\n\n").slice(-CONVERSATION_CHARACTER_LIMIT)
}

/**
 * Collects the names a dictation could mention. The model gets only names, because it answers the dictation as the
 * agent when it sees the agent's instructions or the conversation.
 */
const collectNames = async (pi: ExtensionAPI, ctx: ExtensionContext) => {
  const projectFiles = await listProjectFiles(pi, ctx.cwd)
  // The agent's instructions include every `AGENTS.md`, which names the project's tools.
  const text = `${ctx.getSystemPrompt()}\n${getRecentConversation(ctx)}`
  const codeSpans = [...text.matchAll(CODE_SPAN)].flatMap(({ groups }) => groups?.["name"] ?? [])
  return [...new Set([path.basename(ctx.cwd), ...projectFiles, ...codeSpans])]
}

const toWords = (text: string) => text.toLowerCase().match(WORD) ?? []

/** Catches a reply that answers the dictation, which is mostly words the speaker never said. */
const isMostlyNewWords = (cleanedText: string, dictation: string) => {
  const dictatedWords = new Set(toWords(dictation))
  const cleanedWords = toWords(cleanedText)
  const newWords = cleanedWords.filter((word) => !dictatedWords.has(word))
  return newWords.length > cleanedWords.length * NEW_WORD_SHARE_LIMIT
}

/** Returns `undefined` when the model can't be reached, doesn't finish, or replies with something else. */
const cleanUpDictation = async (pi: ExtensionAPI, ctx: ExtensionContext, dictation: string) => {
  const model = ctx.modelRegistry.find(CLEANUP_PROVIDER, CLEANUP_MODEL)
  if (!model) return

  const names = await collectNames(pi, ctx)
  const content = [
    `<names>\n${names.join("\n")}\n</names>`,
    `<dictation>\n${dictation}\n</dictation>`,
    "Clean up the dictation. Use the names only for spelling.",
  ].join("\n\n")

  try {
    const response = await ctx.modelRegistry.complete(
      model,
      { systemPrompt: CLEANUP_PROMPT, messages: [{ role: "user", content, timestamp: Date.now() }] },
      { signal: AbortSignal.timeout(CLEANUP_TIMEOUT_MS) },
    )
    if (response.stopReason !== "stop") return
    const cleanedText = CLEANED_TEXT.exec(toText(response.content))?.groups?.["text"]?.trim()
    if (!cleanedText || isMostlyNewWords(cleanedText, dictation)) return
    return cleanedText
  } catch {
    return
  }
}

/**
 * Cleans up dictation from Pi Voice before it reaches the prompt, and keeps it from collapsing into a paste marker. Pi
 * Voice inserts its text as if it were pasted, and Pi collapses long pastes.
 */
const handleDictation = (pi: ExtensionAPI, ctx: ExtensionContext) => {
  if (ctx.mode !== "tui") return

  // Only a paste from the terminal passes through here before it reaches the editor.
  let terminalInput = ""
  ctx.ui.onTerminalInput((data) => {
    terminalInput = data
    return
  })

  const createPreviousEditor = ctx.ui.getEditorComponent()
  ctx.ui.setEditorComponent((tui, theme, keybindings) => {
    const editor = createPreviousEditor?.(tui, theme, keybindings) ?? new CustomEditor(tui, theme, keybindings)

    const insertDictation = async (dictation: string) => {
      const cleanedText = await cleanUpDictation(pi, ctx, dictation)
      if (cleanedText === undefined) ctx.ui.notify("Couldn't clean up the dictation, so it's as you said it", "warning")
      editor.insertTextAtCursor?.(cleanedText ?? dictation)
      tui.requestRender()
    }

    const handleInput = editor.handleInput.bind(editor)
    editor.handleInput = (data) => {
      const isDictation = data.startsWith(PASTE_START) && data !== terminalInput
      if (isDictation && editor.insertTextAtCursor)
        void insertDictation(data.slice(PASTE_START.length, -PASTE_END.length))
      else handleInput(data)
    }
    return editor
  })
}

const dictationExtension = (pi: ExtensionAPI) => {
  pi.on("session_start", (_event, ctx) => {
    handleDictation(pi, ctx)
  })
}

export default dictationExtension
