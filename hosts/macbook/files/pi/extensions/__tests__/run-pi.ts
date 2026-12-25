import path from "node:path"
import process from "node:process"

import { createShell } from "@adamhl8/configs/test"
import { getPackageDir } from "@earendil-works/pi-coding-agent"
import { type } from "arktype"
import bun from "bun"

interface RunPiOptions {
  extensionPath: string
  /** Stands in for `~/.pi/agent`. */
  agentDir: string
  cwd: string
  sessionFile?: string
  /** What to pick when Pi shows a list. Without it, the list is dismissed. */
  choice?: string
}

const PI_CLI_PATH = path.join(getPackageDir(), "dist/bundle/cli.js")

const messageSchema = type({ type: "'response'" })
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

/** Runs slash commands in a real Pi, one after another. Returns the notifications, lists, and crashes it showed. */
export const runPi = async (commands: string[], options: RunPiOptions): Promise<string[]> => {
  const { extensionPath, agentDir, cwd, sessionFile, choice } = options
  // Get the path of the real Node, because Bask puts a `node` that runs Bun on `PATH`.
  const { stdout: nodePath } = await createShell({ localBins: false })`node -p process.execPath`
  const sessionArgs = sessionFile ? ["--session", sessionFile] : ["--no-session"]
  const pi = bun.spawn(
    [nodePath, PI_CLI_PATH, "--mode", "rpc", "--offline", "-ne", "-e", extensionPath, ...sessionArgs],
    {
      cwd,
      env: { PATH: process.env["PATH"], HOME: agentDir, PI_CODING_AGENT_DIR: agentDir },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "ignore",
    },
  )

  const remainingCommands = commands.values()
  const send = (message: object) => {
    void pi.stdin.write(`${JSON.stringify(message)}\n`)
    void pi.stdin.flush()
  }
  const sendNextCommand = () => {
    const { value: message } = remainingCommands.next()
    if (message === undefined) void pi.stdin.end()
    else send({ type: "prompt", message })
  }

  const shown: string[] = []
  sendNextCommand()
  for await (const line of readLines(pi.stdout)) {
    const message = messageSchema(JSON.parse(line))
    // Skip what the tests don't look at, like the entries Pi saves.
    if (message instanceof type.errors) continue

    if (message.type === "response") sendNextCommand()
    else if (message.type === "extension_error") shown.push(`crash: ${message.error}`)
    else if (message.method === "notify") shown.push(`${message.notifyType}: ${message.message}`)
    else {
      shown.push(`${message.title} ${message.options.join(" | ")}`)
      const answer = choice === undefined ? { cancelled: true } : { value: choice }
      send({ type: "extension_ui_response", id: message.id, ...answer })
    }
  }
  return shown
}
