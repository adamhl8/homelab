import path from "node:path"
import process from "node:process"

import { createShell } from "@adamhl8/configs/test"
import { getPackageDir } from "@earendil-works/pi-coding-agent"

import type { Reply } from "#hosts/macbook/files/pi/extensions/__tests__/scripted-model.ts"
import { startScriptedModel } from "#hosts/macbook/files/pi/extensions/__tests__/scripted-model.ts"

export interface PiOptions {
  extensionPaths: string[]
  /** Stands in for `~/.pi/agent`. */
  agentDir: string
  cwd: string
  sessionFile?: string
  /** What the agent does, one entry per request. After the last one it only replies with text. */
  replies?: Reply[]
}

const PI_CLI_PATH = path.join(getPackageDir(), "dist/bundle/cli.js")

/** Starts the scripted model, and builds the command for a real Pi that has only the given extensions. */
export const preparePi = async (options: PiOptions) => {
  const { extensionPaths, agentDir, cwd, sessionFile, replies = [] } = options
  const model = await startScriptedModel(agentDir, replies)
  // Get the path of the real Node, because Bask puts a `node` that runs Bun on `PATH`.
  const { stdout: nodePath } = await createShell({ localBins: false })`node -p process.execPath`
  const extensionArgs = extensionPaths.flatMap((extensionPath) => ["-e", extensionPath])
  const sessionArgs = sessionFile ? ["--session", sessionFile] : ["--no-session"]
  return {
    command: [nodePath, PI_CLI_PATH, "--offline", "-ne", "--model", model.name, ...extensionArgs, ...sessionArgs],
    cwd,
    env: { PATH: process.env["PATH"], HOME: agentDir, PI_CODING_AGENT_DIR: agentDir },
    model,
  }
}
