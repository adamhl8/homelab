import { once } from "node:events"

import { type } from "arktype"
import bun from "bun"

import type { PiOptions } from "#hosts/macbook/files/pi/extensions/__tests__/prepare-pi.ts"
import { preparePi } from "#hosts/macbook/files/pi/extensions/__tests__/prepare-pi.ts"

export interface RunPiOptions extends PiOptions {
  /** What to pick when Pi shows a list. Without it, the list is dismissed. */
  choice?: string
}

const messageSchema = type({ type: "'response'", id: "string", "data?": { "disposition?": "string" } })
  .or({ type: "'agent_settled'" })
  .or({
    type: "'tool_execution_end'",
    toolName: "'workflow'",
    result: { content: type({ text: "string" }).array() },
    isError: "boolean",
  })
  .or({ type: "'extension_error'", error: "string" })
  .or({ type: "'extension_ui_request'", method: "'notify'", message: "string", notifyType: "string = 'info'" })
  .or({ type: "'extension_ui_request'", id: "string", method: "'select'", title: "string", options: "string[]" })

const readLines = async function* readLines(stream: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder()
  let text = ""
  for await (const chunk of stream) {
    const lines = `${text}${decoder.decode(chunk, { stream: true })}`.split("\n")
    text = lines.pop() ?? ""
    yield* lines
  }
}

/**
 * Sends messages and slash commands to a real Pi, one after another. Returns the notifications, lists, crashes, and
 * results of the `workflow` tool it showed, and the texts of each request to the model.
 */
export const runPi = async (messages: string[], options: RunPiOptions) => {
  const { choice } = options
  const events = new EventTarget()
  const responseHandlers = new Map<string, (hasStarted: boolean) => void>()

  const { command, cwd, env, model } = await preparePi(options)
  const pi = bun.spawn([...command, "--mode", "rpc"], { cwd, env, stdin: "pipe", stdout: "pipe", stderr: "inherit" })

  const write = (message: object) => {
    void pi.stdin.write(`${JSON.stringify(message)}\n`)
    void pi.stdin.flush()
  }
  /** Waits until Pi is done with the message, including the agent's reply when there is one. */
  const send = async (message: string) => {
    const settled = once(events, "settled")
    const id = bun.randomUUIDv7()
    const { promise: hasStarted, resolve } = Promise.withResolvers<boolean>()
    responseHandlers.set(id, resolve)
    write({ id, type: "prompt", message })
    if (await hasStarted) await settled
  }

  const sendMessages = async () => {
    // oxlint-disable-next-line no-await-in-loop - Each message has to wait until Pi is done with the last one
    for (const message of messages) await send(message)
    await pi.stdin.end()
  }
  const sending = sendMessages()

  const shown: string[] = []
  for await (const line of readLines(pi.stdout)) {
    const message = messageSchema(JSON.parse(line))
    // Skip what the tests don't look at, like the entries Pi saves.
    if (message instanceof type.errors) continue

    if (message.type === "response") responseHandlers.get(message.id)?.(message.data?.disposition === "started")
    else if (message.type === "agent_settled") events.dispatchEvent(new Event("settled"))
    else if (message.type === "tool_execution_end") {
      const text = message.result.content.map((part) => part.text).join("")
      shown.push(`${message.isError ? "refused" : "agent"}: ${text}`)
    } else if (message.type === "extension_error") shown.push(`crash: ${message.error}`)
    else if (message.method === "notify") shown.push(`${message.notifyType}: ${message.message}`)
    else {
      shown.push(`${message.title} ${message.options.join(" | ")}`)
      const answer = choice === undefined ? { cancelled: true } : { value: choice }
      write({ type: "extension_ui_response", id: message.id, ...answer })
    }
  }
  await sending
  await model.stop()
  return { shown, requests: model.requests }
}
