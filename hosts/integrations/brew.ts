import type { Host } from "tsinfra"

import type { BrewPackages } from "#hosts/integrations/brew/packages.ts"
import { ensureBrewPackages } from "#hosts/integrations/brew/packages.ts"
import { setUpBrewSudo } from "#hosts/integrations/brew/sudo.ts"
import { upgradeBrewPackages } from "#hosts/integrations/brew/upgrade.ts"

interface BrewOptions {
  /** Runs `brew update --force` first, in `plan` too, so the steps after it see the newest versions. */
  updateBrew?: boolean
  /** Upgrades every outdated formula and cask, dependencies included. It doesn't upgrade App Store apps or uv tools. */
  upgrade?: boolean
  /** With `upgrade`, also upgrades casks that update themselves. */
  greedy?: boolean
  /** Installs over apps and files brew didn't put there, instead of failing. */
  force?: boolean
  /** Gives brew the sudo password, for casks that run an installer or uninstaller as root. */
  sudoPassword?: string
}

/**
 * Installs `packages`, removes anything installed outside them, and cleans up after a change. Returns the install step,
 * for the `needs` of steps that use what it installs. Leaves out the upgrade step, because upgrades are usually
 * pending.
 */
export const brewPackages = async (h: Host, packages: BrewPackages, options: BrewOptions = {}) => {
  const { updateBrew = false, upgrade = false, greedy = false, force = false, sudoPassword } = options
  const sudo = await setUpBrewSudo(h, sudoPassword)

  // Read the update so it also runs in `plan`, because only `brew update` refreshes third-party taps.
  if (updateBrew) await h.read("brew update --force")

  const packagesResult = await ensureBrewPackages(h, packages, { force, sudo })
  const changeResults = [packagesResult]
  if (upgrade) {
    const upgradeResult = await upgradeBrewPackages(h, { needs: [packagesResult], greedy, sudo })
    changeResults.push(upgradeResult)
  }

  await h.run("Remove unused brew dependencies", "brew autoremove", { after: changeResults })
  await h.run("Remove old brew versions and downloads", "brew cleanup --prune=all --scrub", { after: changeResults })
  return packagesResult
}
