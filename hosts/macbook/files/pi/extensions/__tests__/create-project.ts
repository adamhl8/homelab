import { realpath, rm } from "node:fs/promises"
import path from "node:path"

import { makeTempDir } from "@adamhl8/configs/test"
import { SessionManager } from "@earendil-works/pi-coding-agent"
import bun from "bun"

import { openPi } from "#hosts/macbook/files/pi/extensions/__tests__/open-pi.ts"
import type { PiOptions } from "#hosts/macbook/files/pi/extensions/__tests__/prepare-pi.ts"
import type { RunPiOptions } from "#hosts/macbook/files/pi/extensions/__tests__/run-pi.ts"
import { runPi } from "#hosts/macbook/files/pi/extensions/__tests__/run-pi.ts"

/** The default context window of a model in `models.json`. */
const CONTEXT_WINDOW = 128_000

type ProjectRunOptions = Pick<RunPiOptions, "choice" | "sessionFile" | "replies">

interface ConfigOptions {
  workflow?: string
  prompt?: string
}

const EXTENSION_PATHS = [
  path.join(import.meta.dir, "../workflow.ts"),
  path.join(import.meta.dir, "fixtures/other-extension.ts"),
]
const CONFIG_PATH = path.join(import.meta.dir, "../workflow/__tests__/fixtures/workflow.yaml")

/** The stages of a run that was just started with the fixture's config. */
export const NEW_STAGES = [
  { name: "Plan", done: false, current: true },
  { forEach: "piece", items: [] },
  { name: "Final review", done: false, current: false },
]

/** Gives each test a project and a Pi folder of its own, because the tests run at the same time. */
export const createProject = async () => {
  // Resolve the path, because Pi shows the real one and macOS links its temp folder.
  const dir = await realpath(await makeTempDir())
  const agentDir = path.join(dir, "agent")
  const cwd = path.join(dir, "project")
  const getConfigPath = (workflow: string) => path.join(agentDir, "workflows", `${workflow}.yaml`)
  const configPath = getConfigPath("feature")
  await bun.write(configPath, bun.file(CONFIG_PATH))
  await bun.write(path.join(agentDir, "prompts/cleanup-comments.md"), "Clean up the comments.")
  await bun.write(
    path.join(agentDir, "skills/brainstorming/SKILL.md"),
    "---\nname: brainstorming\ndescription: Explore ideas.\n---\nExplore ideas.",
  )
  await bun.write(path.join(cwd, "index.ts"), "")

  const getProgressFile = (name: string) => bun.file(path.join(cwd, ".workflow", name, "progress.json"))
  const runAll = async (messages: string[], options: ProjectRunOptions = {}) =>
    runPi(messages, { extensionPaths: EXTENSION_PATHS, agentDir, cwd, ...options })
  return {
    cwd,
    configPath,
    getProgressFile,
    writeConfig: async (stages: object[], options: ConfigOptions = {}) => {
      const { workflow = "feature", prompt } = options
      await bun.write(getConfigPath(workflow), JSON.stringify({ prompt, stages }))
    },
    /** Makes Pi compact as much as it can once the conversation has more tokens than this. */
    compactAt: async (tokens: number) => {
      const compaction = { reserveTokens: CONTEXT_WINDOW - tokens, keepRecentTokens: 1 }
      await bun.write(path.join(agentDir, "settings.json"), JSON.stringify({ compaction }))
    },
    removeInstructions: async () => {
      await rm(path.join(agentDir, "skills"), { recursive: true })
      await rm(path.join(agentDir, "prompts"), { recursive: true })
    },
    /** Creates a saved session with a message in it, because Pi doesn't save one without any. */
    createSession: () => {
      const session = SessionManager.create(cwd, path.join(agentDir, "sessions"))
      session.appendMessage({ role: "user", content: "Hi", timestamp: 0 })
      return { sessionFile: session.getSessionFile() ?? "" }
    },
    writeProgress: async (name: string, stages: object[], workflow = "feature") =>
      getProgressFile(name).write(JSON.stringify({ workflow, stages })),
    run: async (messages: string[], options?: ProjectRunOptions) => {
      const { shown } = await runAll(messages, options)
      return shown
    },
    open: async (options: Pick<PiOptions, "sessionFile" | "replies"> = {}) =>
      openPi({ extensionPaths: EXTENSION_PATHS, agentDir, cwd, ...options }),
    getRequests: async (messages: string[], options?: ProjectRunOptions) => {
      const { requests } = await runAll(messages, options)
      return requests
    },
  }
}
