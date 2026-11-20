import { type } from "arktype"
import type { Host, StepNeeds } from "tsinfra"

import { caskEntry, formulaEntry } from "#hosts/integrations/brew/shared.ts"
import type { BrewSudo } from "#hosts/integrations/brew/sudo.ts"

interface UpgradeOptions {
  needs: StepNeeds
  greedy: boolean
  sudo: BrewSudo
}

type Versioned = [entry: string, version: string]

// Reads `brew outdated --json=v2` into the newest version of each entry, like `{ 'brew "git"': "2.52.0" }`.
// Leave out pinned formulae because `brew upgrade` skips them.
// Leave out `version :latest` casks because `--greedy` always lists them, even right after an upgrade.
const outdatedVersionsSchema = type("string.json.parse")
  .to({
    formulae: type({ name: "string", current_version: "string", pinned: "boolean" }).array(),
    casks: type({ name: "string", current_version: "string" }).array(),
  })
  .pipe(({ formulae, casks }): Record<string, string> =>
    Object.fromEntries([
      ...formulae
        .filter(({ pinned }) => !pinned)
        .map(({ name, current_version }): Versioned => [formulaEntry(name), current_version]),
      ...casks
        .filter(({ current_version }) => current_version !== "latest")
        .map(({ name, current_version }): Versioned => [caskEntry(name), current_version]),
    ]),
  )

// Reads `brew info --json=v2 --installed` into the installed version of each entry.
// Take the last keg of a formula because brew sorts them oldest first.
// Key formulae by `full_name` because that's the name `brew outdated` gives.
const installedVersionsSchema = type("string.json.parse")
  .to({
    formulae: type({ full_name: "string", installed: type({ version: "string" }).array() }).array(),
    casks: type({ token: "string", installed: "string | null" }).array(),
  })
  .pipe(({ formulae, casks }): Record<string, string> =>
    Object.fromEntries([
      ...formulae.flatMap(({ full_name, installed }): Versioned[] => {
        const version = installed.at(-1)?.version
        return version === undefined ? [] : [[formulaEntry(full_name), version]]
      }),
      ...casks.flatMap(({ token, installed }): Versioned[] =>
        installed === null ? [] : [[caskEntry(token), installed]],
      ),
    ]),
  )

/** Upgrades every outdated formula and cask, dependencies included. */
export const upgradeBrewPackages = async (h: Host, options: UpgradeOptions) => {
  const { needs, greedy, sudo } = options
  const greedyFlag = greedy ? " --greedy" : ""
  // Use `brew outdated` because it also covers dependencies that aren't listed.
  const outdatedJson = await h.read(`brew outdated --json=v2${greedyFlag}`)
  const outdated = outdatedVersionsSchema.assert(outdatedJson)

  return h.ensure("Upgrade brew packages", {
    needs,
    want: outdated,
    // Report the installed version of each outdated entry, so the plan shows each upgrade as `old -> new`.
    check: async ({ read }) => {
      const installedJson = await read("brew info --json=v2 --installed")
      const installed = installedVersionsSchema.assert(installedJson)
      const outdatedInstalled = Object.entries(installed).filter(([entry]) => Object.hasOwn(outdated, entry))
      return Object.fromEntries(outdatedInstalled)
    },
    fix: `${sudo.prefix}brew upgrade${greedyFlag}`,
    secretEnv: sudo.secretEnv,
  })
}
