import { type } from "arktype"
import type { Host } from "tsinfra"

import { caskEntry, formulaEntry } from "#hosts/integrations/brew/shared.ts"
import type { BrewSudo } from "#hosts/integrations/brew/sudo.ts"

/** The packages to keep installed, by Brewfile entry type. */
export interface BrewPackages {
  taps?: string[]
  brews?: string[]
  casks?: string[]
  /** App Store apps, as `{ name: id }`. */
  mas?: Record<string, string>
  uv?: string[]
}

interface PackagesOptions {
  force: boolean
  sudo: BrewSudo
}

// Print brew bundle's skip lists through `brew`, because `brew` also loads them from its `brew.env` files.
const SKIP_LISTS_COMMAND = `brew ruby -e 'require "json"; puts JSON.generate(%w[tap brew cask mas].to_h { |type| [type, ENV.fetch("HOMEBREW_BUNDLE_#{type.upcase}_SKIP", "").split] })'`
const skipListsSchema = type("string.json.parse").to("Record<string, string[]>")
type SkipLists = typeof skipListsSchema.infer

// Matches an entry by name, or by ID for App Store apps, the same way brew bundle does.
const SKIPPABLE_LINE = /^(?<kind>tap|brew|cask|mas) "(?<name>[^"]+)"(?:, id: (?<id>\d+))?/v

// Trust each tap because Homebrew only loads formulae and casks from a non-official tap you trust.
const toBrewfileLines = (packages: BrewPackages): string[] => {
  const { taps = [], brews = [], casks = [], mas = {}, uv = [] } = packages
  return [
    ...taps.map((tap) => `tap "${tap}", trusted: true`),
    ...brews.map(formulaEntry),
    ...casks.map(caskEntry),
    ...Object.entries(mas).map(([name, id]) => `mas "${name}", id: ${id}`),
    ...uv.map((tool) => `uv "${tool}"`),
  ]
}

// Turns Brewfile lines into entries like `brew "git"`, cut at the first comma to drop options like `id:`.
const toEntries = (lines: string[]): Set<string> =>
  new Set(lines.filter((line) => line && !line.startsWith("#")).map((line) => line.split(",")[0] ?? line))

// Turns `brew autoremove --dry-run` output into entries like `brew "libfoo"`.
// It prints a `==> Would autoremove` header, then one formula per line.
const toOrphanEntries = (output: string): Set<string> =>
  new Set(
    output
      .split("\n")
      .filter((line) => line && !line.includes("==>"))
      .map(formulaEntry),
  )

const FORMULA_ENTRY = /^brew "(?<name>[^"]+)"$/v

const toFormulaNames = (entries: string[]): string[] =>
  entries.flatMap((entry) => FORMULA_ENTRY.exec(entry)?.groups?.["name"] ?? [])

const isSkipped = (line: string, skipLists: SkipLists): boolean => {
  const groups = SKIPPABLE_LINE.exec(line)?.groups
  if (groups?.["kind"] === undefined || groups["name"] === undefined) return false
  const skips = skipLists[groups["kind"]] ?? []
  return skips.includes(groups["name"]) || (groups["id"] !== undefined && skips.includes(groups["id"]))
}

/** Installs `packages` and removes anything installed outside them, orphaned dependencies included, without upgrading. */
export const ensureBrewPackages = async (h: Host, packages: BrewPackages, options: PackagesOptions) => {
  const { force, sudo } = options
  const forceFlag = force ? " --force" : ""
  const brewfileLines = toBrewfileLines(packages)
  const brewfile = brewfileLines.join("\n")
  const wanted = toEntries(brewfileLines)

  return h.ensure("Brew packages", {
    want: wanted,
    // Use `brew bundle dump` because it prints what's installed in the Brewfile format.
    // Add orphaned dependencies because `brew bundle dump` lists only formulae installed on request.
    // `brew bundle cleanup` removes them in the fix.
    // Count entries that brew bundle skips as installed, like `brew bundle check` does.
    check: async ({ read }) => {
      const dump = await read("brew bundle dump --file=-")
      const installed = toEntries(dump.split("\n"))
      const autoremoveOutput = await read("brew autoremove --dry-run")
      const orphans = toOrphanEntries(autoremoveOutput)
      const skipListsJson = await read(SKIP_LISTS_COMMAND)
      const skipLists = skipListsSchema.assert(skipListsJson)
      const skippedLines = brewfileLines.filter((line) => isSkipped(line, skipLists))
      const skipped = toEntries(skippedLines)
      return installed.union(orphans).union(skipped)
    },
    fix: async ({ exec }, { missing, extra }) => {
      const bundleOptions = { input: brewfile, secretEnv: sudo.secretEnv }
      if (missing.length > 0) await exec(`${sudo.prefix}brew bundle install${forceFlag} --file=-`, bundleOptions)
      if (extra.length === 0) return
      // Mark extra formulae as dependencies first, because `brew bundle cleanup` keeps any that the Brewfile needs.
      // `brew bundle dump` stops listing them once they aren't installed on request.
      const extraFormulae = toFormulaNames(extra)
      if (extraFormulae.length > 0)
        await exec("xargs brew tab --no-installed-on-request", { input: extraFormulae.join("\n") })
      await exec(`${sudo.prefix}brew bundle cleanup --force --file=-`, bundleOptions)
    },
    // Keep this step from upgrading, so the plan shows upgrades only in the upgrade step.
    env: { HOMEBREW_BUNDLE_NO_UPGRADE: "1" },
  })
}
