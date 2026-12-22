import type { Host } from "tsinfra"

import { installAppFromDmg } from "#hosts/lib/dmg.ts"
import { parseAssetUrl } from "#hosts/lib/github-release.ts"

const RELEASE_URL = "https://api.github.com/repos/RPGLogs/Uploaders-archon/releases/latest"

/** Installs Archon from its latest GitHub release. There's no cask, and Archon updates itself after that. */
export const installArchon = async (h: Host) =>
  h.ensure("Archon", {
    want: true,
    check: 'test -d "/Applications/Archon App.app"',
    fix: async ({ exec }) => {
      const releaseJson = await exec(`curl -fsSL ${RELEASE_URL}`)
      const dmgUrl = parseAssetUrl(releaseJson, ".dmg")
      await installAppFromDmg(exec, dmgUrl, "Archon App")
    },
  })
