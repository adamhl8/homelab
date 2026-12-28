import type { Host } from "tsinfra"
import { PRIVATE_FILE_MODE } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { gitClones } from "#hosts/integrations/git-clones.ts"
import { gitConfig } from "#hosts/integrations/git-config.ts"
import { MACBOOK, REPO } from "#hosts/lib/paths.ts"
import { secret } from "#hosts/lib/sops.ts"

const GIT = `${MACBOOK}/git`

/** Links the configs of git and gh, and clones my repos. */
export const setupGit = async (h: Host) => {
  await linkFiles(h, {
    "~/.gitconfig": `${GIT}/.gitconfig`,
    "~/.config/git/ignore": `${GIT}/ignore`,
    "~/.ssh/allowed_signers": `${GIT}/allowed_signers`,
    // Use owner-only like gh, which writes its config files 600 because the same directory can hold tokens.
    "~/.config/gh/config.yml": { source: `${GIT}/gh-config.yml`, mode: PRIVATE_FILE_MODE },
  })

  await gitConfig(h, REPO, { "remote.origin.url": "git@github.com:adamhl8/homelab.git" })
  await gitClones(
    h,
    {
      "adamhl8/*": "~/dev/*",
      "adamhl8/homelab": "~/homelab",
      "adamhl8/obsidian": "~/obsidian",
      "Parlay-Finance/prevet": "~/parlay/prevet",
    },
    { exclude: ["adamhl8/share"], githubToken: await secret("gh_token") },
  )
}
