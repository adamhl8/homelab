import type { Host } from "tsinfra"

import { installAppFromDmg } from "#hosts/lib/dmg.ts"
import { parseDmgUrl } from "#hosts/macbook/apps/archon/release.ts"

const RELEASE_URL = "https://api.github.com/repos/RPGLogs/Uploaders-archon/releases/latest"

/** Installs Archon from its latest GitHub release. There's no cask, and Archon updates itself after that. */
export const installArchon = async (h: Host) =>
  h.ensure("Archon", {
    want: true,
    check: 'test -d "/Applications/Archon App.app"',
    fix: async ({ exec }) => {
      const releaseJson = await exec(`curl -fsSL ${RELEASE_URL}`)
      const dmgUrl = parseDmgUrl(releaseJson)
      await installAppFromDmg(exec, dmgUrl, "Archon App")
    },
  })
