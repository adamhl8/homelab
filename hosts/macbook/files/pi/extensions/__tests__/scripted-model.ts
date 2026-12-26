import path from "node:path"

import { type } from "arktype"
import bun from "bun"

interface ToolCall {
  name: string
  arguments: object
}

/** The tool calls to reply with. A function can do something first, while the agent waits for the reply. */
export type Reply = ToolCall[] | (() => ToolCall[] | Promise<ToolCall[]>)

const contentSchema = type("string | null").or(type({ text: "string" }).array())
const messageSchema = type({ role: "string", "content?": contentSchema })
const requestSchema = type({ messages: messageSchema.array(), "tools?": "unknown[]" })

/** Gives the text of each message, without the system prompt and the tool calls. */
const readTexts = (messages: (typeof messageSchema.infer)[]): string[] =>
  messages.flatMap(({ role, content }) => {
    if (role === "system" || !content) return []
    return typeof content === "string" ? [content] : [content.map(({ text }) => text).join("")]
  })

const toChunk = (delta: object, finishReason: "stop" | "tool_calls" | null) => {
  const choice = { index: 0, delta, finish_reason: finishReason }
  return `data: ${JSON.stringify({ id: "reply", object: "chat.completion.chunk", choices: [choice] })}\n\n`
}

const formatReply = (toolCalls: ToolCall[]): string => {
  // oxlint-disable-next-line unicorn/no-null - The API uses `null` for a reply that isn't finished
  if (toolCalls.length === 0) return [toChunk({ content: "Done." }, null), toChunk({}, "stop")].join("")
  const calls = toolCalls.map((toolCall, index) => ({
    index,
    id: bun.randomUUIDv7(),
    type: "function",
    function: { name: toolCall.name, arguments: JSON.stringify(toolCall.arguments) },
  }))
  // oxlint-disable-next-line unicorn/no-null - The API uses `null` for a reply that isn't finished
  return [toChunk({ tool_calls: calls }, null), toChunk({}, "tool_calls")].join("")
}

/**
 * Starts a local server that gives the replies in order, and only text after that. Adds it to Pi's models, and keeps
 * the texts of each request. The requests Pi makes for a summary only get text, and aren't kept.
 */
export const startScriptedModel = async (agentDir: string, replies: Reply[]) => {
  const remainingReplies = replies.values()
  const requests: string[][] = []
  const server = bun.serve({
    port: 0,
    fetch: async (request) => {
      const { messages, tools } = requestSchema.assert(await request.json())
      const isSummary = tools === undefined
      if (!isSummary) requests.push(readTexts(messages))
      const { value: reply = [] } = isSummary ? {} : remainingReplies.next()
      const toolCalls = typeof reply === "function" ? await reply() : reply
      return new Response(`${formatReply(toolCalls)}data: [DONE]\n\n`, {
        headers: { "content-type": "text/event-stream" },
      })
    },
  })

  const provider = {
    baseUrl: `${server.url.origin}/v1`,
    api: "openai-completions",
    apiKey: "none",
    models: [{ id: "scripted" }],
  }
  await bun.write(path.join(agentDir, "models.json"), JSON.stringify({ providers: { local: provider } }))
  return { name: "local/scripted", requests, stop: async () => server.stop(true) }
}
