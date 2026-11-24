import { describe, expect, it } from "bun:test"
import crypto from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import process from "node:process"

import bun, { $, Glob } from "bun"

import { writeFloat32 } from "#hosts/integrations/macos/__tests__/fixtures/write-float32.ts"
import { OSASCRIPT, toJxa } from "#hosts/integrations/macos/shared/jxa.ts"

const FIXTURE_HOSTS = path.join(import.meta.dir, "fixtures/hosts")
const PREFERENCES = path.join(os.homedir(), "Library/Preferences")
const CONTAINERS = path.join(os.homedir(), "Library/Containers")
const TIMEOUT_MS = 30_000
// Match the declared hotkey's ID, with only the space bar's character code, key code, and every modifier.
const HOTKEY_PLAN =
  /133:\s+enabled: \(none\) -> true\s+value:\s+type: \(none\) -> standard\s+parameters:\s+\+32\s+\+49\s+\+1966080\s+99999:/v
const TRAILING_NEWLINE = /\n$/v

interface TsinfraRun {
  exitCode: number
  output: string
}

// Name the host as the fixture does, by its file name and the domain.
const runTsinfra = async (
  command: "apply" | "plan",
  domain: string,
  fixture: "defaults-test" | "defaults-test-current-host" | "defaults-test-hotkeys" = "defaults-test",
): Promise<TsinfraRun> => {
  const hostName = `${fixture}-${domain}`
  const result = await $`bunx tsinfra ${command} ${hostName} --hosts-dir ${FIXTURE_HOSTS}`
    .env({ ...process.env, DEFAULTS_TEST_DOMAIN: domain })
    .nothrow()
    .quiet()
  return { exitCode: result.exitCode, output: `${result.stdout.toString()}${result.stderr.toString()}` }
}

// Match against the whole run so a failure shows what tsinfra printed.
const expectExit = (run: TsinfraRun, exitCode: number) => {
  expect(run).toMatchObject({ exitCode })
}

const toContainerPreferences = (domain: string) => path.join(CONTAINERS, domain, "Data/Library/Preferences")

const deleteDomain = async (domain: string) => {
  await $`defaults delete ${domain}`.nothrow().quiet()
  await $`defaults -currentHost delete ${domain}`.nothrow().quiet()
  await $`defaults delete ${path.join(toContainerPreferences(domain), domain)}`.nothrow().quiet()
  const byHostFiles = await Array.fromAsync(new Glob(`ByHost/${domain}.*.plist`).scan(PREFERENCES))
  const files = [`${domain}.plist`, ...byHostFiles].map((file) => path.join(PREFERENCES, file))
  await Promise.all(files.map(async (file) => fs.rm(file, { force: true })))
  await fs.rm(path.join(CONTAINERS, domain), { recursive: true, force: true })
}

// Give each test its own domain because the tests run concurrently.
const withDomain = async (test: (domain: string, dir: string) => Promise<void>) => {
  const domain = `dev.homelab.defaults-test.${crypto.randomUUID()}`
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "defaults-test-"))
  try {
    await test(domain, dir)
  } finally {
    await deleteDomain(domain)
    await fs.rm(dir, { recursive: true })
  }
}

// Read through `plutil` because `defaults read` prints data cut short and can't show a value's type.
// Take `source` as a domain or as a plist's path without `.plist`, because `defaults export` reads either.
const exportToPlutil = async (source: string, dir: string) => {
  const file = path.join(dir, "export.plist")
  await $`defaults export ${source} ${file}`.quiet()
  return async (...args: string[]) => (await $`plutil ${args} ${file}`.text()).replace(TRAILING_NEWLINE, "")
}

describe.skipIf(process.platform !== "darwin")("macosDefaults", () => {
  it(
    "should write every value type so defaults reads it back",
    async () =>
      withDomain(async (domain, dir) => {
        expectExit(await runTsinfra("apply", domain), 0)
        const plutil = await exportToPlutil(domain, dir)

        expect(await plutil("-type", "flag")).toBe("bool")
        expect(await plutil("-type", "count")).toBe("integer")
        expect(await plutil("-type", "ratio")).toBe("float")
        expect(await plutil("-extract", "text", "raw")).toBe('q"$\\\n⌘')
        expect(await plutil("-extract", "blob", "raw")).toBe("AAEC")
        expect(await plutil("-extract", "dict.shortcut.secureData", "raw")).toBe("AAEC")
        expect(await plutil("-extract", "list", "json", "-o", "-")).toBe('["b","a"]')
        expect(await plutil("-extract", "Key With Space", "raw")).toBe("x")
      }),
    TIMEOUT_MS,
  )

  it(
    "should write the defaults under currentHost to the current host domain",
    async () =>
      withDomain(async (domain) => {
        expectExit(await runTsinfra("apply", domain, "defaults-test-current-host"), 0)

        const currentHost = await $`defaults -currentHost read ${domain} dotted.key.name`.text()
        expect(currentHost).toContain("src = 1")
        expect(currentHost).toContain("dst = 2")
        expect((await $`defaults read ${domain} dotted.key.name`.nothrow().quiet()).exitCode).toBe(1)
        expect(await $`defaults read ${domain} anyHost`.text()).toBe("1\n")
        expect((await $`defaults -currentHost read ${domain} anyHost`.nothrow().quiet()).exitCode).toBe(1)
        expectExit(await runTsinfra("plan", domain, "defaults-test-current-host"), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should plan clean after apply",
    async () =>
      withDomain(async (domain) => {
        expectExit(await runTsinfra("apply", domain), 0)
        expectExit(await runTsinfra("plan", domain), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should leave unlisted dict entries alone",
    async () =>
      withDomain(async (domain, dir) => {
        await $`defaults write ${domain} dict -dict extra -string kept`.quiet()
        expectExit(await runTsinfra("apply", domain), 0)
        const plutil = await exportToPlutil(domain, dir)
        expect(await plutil("-extract", "dict.extra", "raw")).toBe("kept")

        await $`defaults write ${domain} dict -dict-add extra -string changed`.quiet()
        expectExit(await runTsinfra("plan", domain), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should leave an unlisted nested key alone",
    async () =>
      withDomain(async (domain, dir) => {
        expectExit(await runTsinfra("apply", domain), 0)
        // Write the entry as plist XML because the old-style `{ nested = 1; }` form stores strings.
        const gained = "<dict><key>nested</key><integer>1</integer><key>added</key><integer>2</integer></dict>"
        await $`defaults write ${domain} dict -dict-add keep ${gained}`.quiet()
        expectExit(await runTsinfra("plan", domain), 0)

        const drifted = "<dict><key>nested</key><integer>3</integer><key>added</key><integer>2</integer></dict>"
        await $`defaults write ${domain} dict -dict-add keep ${drifted}`.quiet()
        expectExit(await runTsinfra("apply", domain), 0)
        const plutil = await exportToPlutil(domain, dir)
        expect(await plutil("-extract", "dict.keep.nested", "raw")).toBe("1")
        expect(await plutil("-extract", "dict.keep.added", "raw")).toBe("2")
        expectExit(await runTsinfra("plan", domain), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should fix every listed nested key that drifts",
    async () =>
      withDomain(async (domain, dir) => {
        expectExit(await runTsinfra("apply", domain), 0)
        await $`defaults write ${domain} dict -dict-add shortcut "{ secureData = <000102>; string = changed; }"`.quiet()
        expectExit(await runTsinfra("apply", domain), 0)

        const plutil = await exportToPlutil(domain, dir)
        expect(await plutil("-extract", "dict.shortcut.secureData", "raw")).toBe("AAEC")
        expect(await plutil("-extract", "dict.shortcut.string", "raw")).toBe("⌘")
        expectExit(await runTsinfra("plan", domain), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should remove the keys set to null",
    async () =>
      withDomain(async (domain, dir) => {
        expectExit(await runTsinfra("apply", domain), 0)
        await $`defaults write ${domain} gone -string x`.quiet()
        await $`defaults write ${domain} dict -dict-add cleanup "{ stale = x; kept = y; }"`.quiet()
        expectExit(await runTsinfra("plan", domain), 2)

        expectExit(await runTsinfra("apply", domain), 0)
        const plutil = await exportToPlutil(domain, dir)
        expect(await plutil("-extract", "dict.cleanup", "json", "-o", "-")).toBe('{"kept":"y"}')
        expect((await $`defaults read ${domain} gone`.nothrow().quiet()).exitCode).toBe(1)
        expectExit(await runTsinfra("plan", domain), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should not create a dict only to remove keys from it",
    async () =>
      withDomain(async (domain, dir) => {
        expectExit(await runTsinfra("apply", domain), 0)
        const plutil = await exportToPlutil(domain, dir)
        expect(await plutil("-p")).not.toContain("cleanup")
        expectExit(await runTsinfra("plan", domain), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should replace a non-dict value with the listed entries",
    async () =>
      withDomain(async (domain, dir) => {
        await $`defaults write ${domain} dict -string oops`.quiet()
        expectExit(await runTsinfra("apply", domain), 0)
        const plutil = await exportToPlutil(domain, dir)
        expect(await plutil("-type", "dict")).toBe("dictionary")
        expectExit(await runTsinfra("plan", domain), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should match a 32-bit float to the value it was written as",
    async () =>
      withDomain(async (domain) => {
        expectExit(await runTsinfra("apply", domain), 0)
        const script = toJxa(writeFloat32, domain, "delay", 0.2)
        await $`${{ raw: OSASCRIPT }}`.env({ ...process.env, SCRIPT: script }).quiet()
        expectExit(await runTsinfra("plan", domain), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should write a sandboxed app's settings to its container",
    async () =>
      withDomain(async (domain, dir) => {
        const containerPreferences = toContainerPreferences(domain)
        await fs.mkdir(containerPreferences, { recursive: true })
        expectExit(await runTsinfra("apply", domain), 0)

        const plutil = await exportToPlutil(path.join(containerPreferences, domain), dir)
        expect(await plutil("-extract", "count", "raw")).toBe("2")
        expect(await bun.file(path.join(PREFERENCES, `${domain}.plist`)).exists()).toBe(false)
        expectExit(await runTsinfra("plan", domain), 0)
      }),
    TIMEOUT_MS,
  )

  it(
    "should refuse current host defaults for a sandboxed app",
    async () =>
      withDomain(async (domain) => {
        await fs.mkdir(toContainerPreferences(domain), { recursive: true })
        const run = await runTsinfra("apply", domain, "defaults-test-current-host")
        expect(run.exitCode).toBe(1)
        expect(run.output).toContain(`Current host defaults for sandboxed app '${domain}' aren't supported`)
      }),
    TIMEOUT_MS,
  )

  it(
    "should warn about a key set only in the other host scope",
    async () =>
      withDomain(async (domain) => {
        await $`defaults -currentHost write ${domain} count -int 2`.quiet()
        const run = await runTsinfra("plan", domain)
        expectExit(run, 2)
        expect(run.output).toContain(
          `warning: 'count' in '${domain}' is set only with -currentHost, so it probably belongs under currentHost`,
        )
      }),
    TIMEOUT_MS,
  )

  // Only plan, because applying would change this Mac's own hotkeys.
  it(
    "should plan the hotkeys section over the same raw hotkey",
    async () =>
      withDomain(async (domain) => {
        const run = await runTsinfra("plan", domain, "defaults-test-hotkeys")
        expectExit(run, 2)
        expect(run.output).toMatch(HOTKEY_PLAN)
        expect(run.output).toContain("enabled: (none) -> raw")
      }),
    TIMEOUT_MS,
  )

  it(
    "should report drift for a changed listed value",
    async () =>
      withDomain(async (domain) => {
        expectExit(await runTsinfra("apply", domain), 0)
        await $`defaults write ${domain} count -int 3`.quiet()
        expectExit(await runTsinfra("plan", domain), 2)
      }),
    TIMEOUT_MS,
  )
})
