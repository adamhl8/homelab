import type { Host } from "tsinfra"

import { resolveClonePaths, toGlobOwners } from "#hosts/integrations/git-clones/clone-paths.ts"
import { buildOwnedReposRequest, parseOwnedRepos } from "#hosts/integrations/git-clones/owned-repos.ts"

// Trust GitHub's host key on the first connection, because a fresh host has no `known_hosts`, and SSH can't ask.
const CLONE_ENV = { GIT_SSH_COMMAND: "ssh -o StrictHostKeyChecking=accept-new" }

const HOME_PREFIX = /^~/v

interface GitClonesOptions {
  /** The repos to leave out of a glob's matches, like `alice/scratch`. */
  exclude?: string[]
  /** Lists the repos a glob matches, private ones included. */
  githubToken: string
}

/**
 * Clones GitHub repos over SSH to the paths in `clonePaths`. It clones only what's missing, and never updates, moves,
 * or removes a clone, because one can hold work that isn't on GitHub.
 *
 * A key is a repo, like `alice/dotfiles`, or a glob, like `alice/*`, whose path has a `*` for the repo's name, like
 * `~/dev/*`. A glob skips archived repos and forks. A repo listed by name is always cloned, and its path wins over a
 * glob's.
 */
export const gitClones = async (h: Host, clonePaths: Record<string, string>, options: GitClonesOptions) => {
  const { exclude = [], githubToken } = options

  const ownedRepos: string[] = []
  for (const owner of toGlobOwners(clonePaths)) {
    const responseJson = await h.read(
      'curl -fsSL -H "Authorization: Bearer $GITHUB_TOKEN" -d "$BODY" https://api.github.com/graphql',
      { env: { BODY: buildOwnedReposRequest(owner) }, secretEnv: { GITHUB_TOKEN: githubToken } },
    )
    ownedRepos.push(...parseOwnedRepos(responseJson))
  }
  const wantedPaths = resolveClonePaths(clonePaths, ownedRepos, exclude)

  // Fill in the home directory here, because `~` doesn't expand inside quotes, and `ls` prints the whole path.
  const toAbsolutePath = (clonePath: string) => clonePath.replace(HOME_PREFIX, h.facts.home)
  const toGitDir = (clonePath: string) => `${toAbsolutePath(clonePath)}/.git`

  return h.ensure("Git clones", {
    want: wantedPaths,
    check: async ({ inspect }) => {
      const gitDirs = Object.values(wantedPaths).map((clonePath) => `"${toGitDir(clonePath)}"`)
      // Use `inspect`, because `ls` exits non-zero when one is missing, and still lists the rest.
      const { stdout } = await inspect(`ls -d ${gitDirs.join(" ")}`)
      const existingGitDirs = new Set(stdout.split("\n"))
      return Object.fromEntries(
        Object.entries(wantedPaths).filter(([, clonePath]) => existingGitDirs.has(toGitDir(clonePath))),
      )
    },
    fix: async ({ exec }, { unmet }) => {
      for (const [repo, clonePath] of Object.entries(unmet))
        await exec(`git clone --quiet git@github.com:${repo}.git "${toAbsolutePath(clonePath)}"`, { env: CLONE_ENV })
    },
  })
}
