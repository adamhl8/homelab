import path from "node:path"

import { Glob } from "bun"

const isGlob = (repo: string) => repo.includes("*")

/** Returns the owner in each glob of `clonePaths`, like `alice` for `alice/*`. */
export const toGlobOwners = (clonePaths: Record<string, string>) => {
  const globs = Object.keys(clonePaths).filter(isGlob)
  const owners = globs.map((glob) => path.dirname(glob))
  return [...new Set(owners)]
}

/**
 * Returns the path to clone each repo to, with each glob in `clonePaths` replaced by the `ownedRepos` it matches. A `*`
 * in a glob's path becomes the repo's name. `exclude` leaves out repos a glob matches, and a repo listed by name wins
 * over a glob.
 */
export const resolveClonePaths = (clonePaths: Record<string, string>, ownedRepos: string[], exclude: string[]) => {
  const resolvedPaths: Record<string, string> = {}
  for (const [glob, pathPattern] of Object.entries(clonePaths)) {
    if (!isGlob(glob)) continue
    if (!pathPattern.includes("*")) throw new Error(`The path for '${glob}' needs a '*' for the repo's name`)
    const matcher = new Glob(glob)
    const matchedRepos = ownedRepos.filter((repo) => matcher.match(repo) && !exclude.includes(repo))
    for (const repo of matchedRepos) resolvedPaths[repo] = pathPattern.replace("*", path.basename(repo))
  }

  const namedPaths = Object.entries(clonePaths).filter(([repo]) => !isGlob(repo))
  return { ...resolvedPaths, ...Object.fromEntries(namedPaths) }
}
