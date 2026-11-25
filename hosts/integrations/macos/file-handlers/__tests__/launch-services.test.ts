import { describe, expect, it } from "bun:test"
import crypto from "node:crypto"
import path from "node:path"
import process from "node:process"

import { $ } from "bun"

const FIXTURE_HOSTS = path.join(import.meta.dir, "fixtures/hosts")
const PREVIEW = "/System/Applications/Preview.app"
const TEXT_EDIT = "/System/Applications/TextEdit.app"
const TIMEOUT_MS = 30_000
const CURRENT_APP = /workflow: (?<app>.+\.app) -> /v

// Only plan, because applying would change this Mac's own handlers.
const planHandlers = async (handlers: Record<string, string[]>) => {
  const id = crypto.randomUUID()
  const result = await $`bunx tsinfra plan file-handlers-test-${id} --hosts-dir ${FIXTURE_HOSTS}`
    .env({ ...process.env, FILE_HANDLERS_TEST: JSON.stringify(handlers), FILE_HANDLERS_TEST_ID: id })
    .nothrow()
    .quiet()
  return { exitCode: result.exitCode, output: `${result.stdout.toString()}${result.stderr.toString()}` }
}

describe.skipIf(process.platform !== "darwin")("fileHandlers", () => {
  it(
    "should plan a change for an extension another app opens, and none for the app that opens it",
    async () => {
      const change = await planHandlers({ [TEXT_EDIT]: ["workflow"] })
      expect(change).toMatchObject({ exitCode: 2 })

      // Take the app from the plan because it depends on what's installed.
      const currentApp = CURRENT_APP.exec(change.output)?.groups?.["app"] ?? ""
      const noChange = await planHandlers({ [currentApp]: ["workflow"] })
      expect(noChange).toMatchObject({ exitCode: 0 })
    },
    TIMEOUT_MS,
  )

  it(
    "should fail the plan for an app that isn't installed",
    async () => {
      const run = await planHandlers({ "/Applications/Not Installed.app": ["pdf"] })
      expect(run.exitCode).toBe(1)
      expect(run.output).toContain("'/Applications/Not Installed.app' isn't an installed app")
    },
    TIMEOUT_MS,
  )

  it(
    "should fail the plan for an extension macOS has no type for",
    async () => {
      const run = await planHandlers({ [PREVIEW]: ["nosuchextension"] })
      expect(run.exitCode).toBe(1)
      expect(run.output).toContain("macOS has no content type for extension 'nosuchextension'")
    },
    TIMEOUT_MS,
  )

  it(
    "should fail the plan for extensions that share a type under two apps",
    async () => {
      const run = await planHandlers({ [PREVIEW]: ["jpg"], [TEXT_EDIT]: ["jpeg"] })
      expect(run.exitCode).toBe(1)
      expect(run.output).toContain("Extensions 'jpg' and 'jpeg' are the same type to macOS, 'public.jpeg'")
    },
    TIMEOUT_MS,
  )
})
