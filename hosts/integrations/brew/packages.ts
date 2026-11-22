import { type } from "arktype"
import type { Host } from "tsinfra"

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

/**
 * The installed or wanted names under each Brewfile entry type, like `{ brew: Set { "git" } }`. An App Store app is its
 * name and ID, like `Xcode (497799835)`.
 */
type BrewEntries = Record<string, Set<string>>

// Print brew bundle's skip lists through `brew`, because `brew` also loads them from its `brew.env` files.
const SKIP_LISTS_COMMAND = `brew ruby -e 'require "json"; puts JSON.generate(%w[tap brew cask mas].to_h { |type| [type, ENV.fetch("HOMEBREW_BUNDLE_#{type.upcase}_SKIP", "").split] })'`
const skipListsSchema = type("string.json.parse").to("Record<string, string[]>")
type SkipLists = typeof skipListsSchema.infer

// Matches a Brewfile entry, like `brew "git"` or `mas "Xcode", id: 497799835`.
const BREWFILE_ENTRY = /^(?<kind>\w+) "(?<name>[^"]+)"(?:, id: (?<id>\d+))?/v

// Trust each tap because Homebrew only loads formulae and casks from a non-official tap you trust.
const toBrewfileLines = (packages: BrewPackages): string[] => {
  const { taps = [], brews = [], casks = [], mas = {}, uv = [] } = packages
  return [
    ...taps.map((tap) => `tap "${tap}", trusted: true`),
    ...brews.map((formula) => `brew "${formula}"`),
    ...casks.map((cask) => `cask "${cask}"`),
    ...Object.entries(mas).map(([name, id]) => `mas "${name}", id: ${id}`),
    ...uv.map((tool) => `uv "${tool}"`),
  ]
}

// Show an App Store app with its name, so the report names it, and its ID, so it's matched by ID.
const toAppLabel = (name: string, id: string) => `${name} (${id})`

// Maps each wanted App Store app's ID to its label.
const toAppLabels = (mas: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(mas).map(([name, id]) => [id, toAppLabel(name, id)]))

// Give every entry type a set, even an empty one, because `brew bundle cleanup` removes what the Brewfile leaves out.
const toWantedEntries = (packages: BrewPackages, appLabels: Record<string, string>): BrewEntries => {
  const { taps = [], brews = [], casks = [], uv = [] } = packages
  const apps = Object.values(appLabels)
  return { tap: new Set(taps), brew: new Set(brews), cask: new Set(casks), mas: new Set(apps), uv: new Set(uv) }
}

// Turns `brew bundle dump` output into entries.
// Label a wanted App Store app by its ID, so a name that differs from the App Store's still matches.
const parseBrewfile = (brewfile: string, appLabels: Record<string, string>): BrewEntries => {
  const entries: BrewEntries = {}
  for (const line of brewfile.split("\n")) {
    const { kind, name, id } = BREWFILE_ENTRY.exec(line)?.groups ?? {}
    if (!kind || !name) continue
    const item = id === undefined ? name : (appLabels[id] ?? toAppLabel(name, id))
    entries[kind] = (entries[kind] ?? new Set()).add(item)
  }
  return entries
}

// Turns `brew autoremove --dry-run` output into formula names.
// It prints a `==> Would autoremove` header, then one formula per line.
const parseOrphans = (output: string): Set<string> =>
  new Set(output.split("\n").filter((line) => line && !line.includes("==>")))

// Match an App Store app by its name or its ID, because brew bundle skips one by either.
const toSkippedApps = (mas: Record<string, string>, skips: string[]): string[] =>
  Object.entries(mas)
    .filter(([name, id]) => skips.includes(name) || skips.includes(id))
    .map(([name, id]) => toAppLabel(name, id))

// Returns the wanted entries that brew bundle skips, with an entry for every wanted type.
const toSkippedEntries = (wanted: BrewEntries, skipLists: SkipLists, mas: Record<string, string>): BrewEntries =>
  Object.fromEntries(
    Object.entries(wanted).map(([kind, items]) => {
      const skips = skipLists[kind] ?? []
      const skippedItems = kind === "mas" ? toSkippedApps(mas, skips) : skips
      return [kind, items.intersection(new Set(skippedItems))]
    }),
  )

const unionEntries = (...entriesList: BrewEntries[]): BrewEntries => {
  const union: BrewEntries = {}
  for (const entries of entriesList)
    for (const [kind, items] of Object.entries(entries)) union[kind] = (union[kind] ?? new Set()).union(items)
  return union
}

/** Installs `packages` and removes anything installed outside them, orphaned dependencies included, without upgrading. */
export const ensureBrewPackages = async (h: Host, packages: BrewPackages, options: PackagesOptions) => {
  const { force, sudo } = options
  const { mas = {} } = packages
  const forceFlag = force ? " --force" : ""
  const brewfile = toBrewfileLines(packages).join("\n")
  const appLabels = toAppLabels(mas)
  const wanted = toWantedEntries(packages, appLabels)

  return h.ensure("Brew packages", {
    want: wanted,
    // Use `brew bundle dump` because it prints what's installed in the Brewfile format.
    // Add orphaned dependencies because `brew bundle dump` lists only formulae installed on request.
    // `brew bundle cleanup` removes them in the fix.
    // Count entries that brew bundle skips as installed, like `brew bundle check` does.
    check: async ({ read }) => {
      const dump = await read("brew bundle dump --file=-")
      const installed = parseBrewfile(dump, appLabels)
      const autoremoveOutput = await read("brew autoremove --dry-run")
      const orphans = parseOrphans(autoremoveOutput)
      const skipListsJson = await read(SKIP_LISTS_COMMAND)
      const skipLists = skipListsSchema.assert(skipListsJson)
      const skipped = toSkippedEntries(wanted, skipLists, mas)
      return unionEntries(installed, { brew: orphans }, skipped)
    },
    fix: async ({ exec }, { unmet, extra, nestedExtra }) => {
      const bundleOptions = { input: brewfile, ...sudo }
      const hasMissing = Object.keys(unmet).length > 0
      if (hasMissing) await exec(`brew bundle install${forceFlag} --file=-`, bundleOptions)
      const hasExtra = Object.keys(extra).length > 0 || nestedExtra.length > 0
      if (!hasExtra) return
      // Mark extra formulae as dependencies first, because `brew bundle cleanup` keeps any that the Brewfile needs.
      // `brew bundle dump` stops listing them once they aren't installed on request.
      const extraFormulae = nestedExtra.find(({ path: [entryType] }) => entryType === "brew")?.value ?? []
      for (const formula of extraFormulae) await exec(`brew tab --no-installed-on-request "${formula}"`)
      await exec("brew bundle cleanup --force --file=-", bundleOptions)
    },
    // Keep this step from upgrading, so the plan shows upgrades only in the upgrade step.
    env: { HOMEBREW_BUNDLE_NO_UPGRADE: "1" },
  })
}
