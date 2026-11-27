import { type } from "arktype"
import { semver } from "bun"

// Match an installed version in `fnm list`, like `* v22.23.3` or `* v26.13.1 default`.
const INSTALLED_VERSION = /^\* (?<version>v\S+)/v

const LATEST_SPEC = "latest"
// Use the range that matches every stable release, because Bun's `semver` leaves pre-releases out of it.
const ANY_STABLE_RANGE = "*"

const releaseIndexSchema = type("string.json.parse").to([{ version: "string" }, "[]"])

/**
 * Returns the newest stable release for each spec, given Node's release index. A spec is `latest`, or a version or
 * range like `22`. Throws for a spec no stable release matches.
 */
export const toNewestVersions = (specs: string[], releaseIndex: string): Record<string, string> => {
  const validReleases = releaseIndexSchema.assert(releaseIndex)
  const releaseVersions = validReleases.map(({ version }) => version)

  const newestVersions: Record<string, string> = {}
  for (const spec of specs) {
    const range = spec === LATEST_SPEC ? ANY_STABLE_RANGE : spec
    const matches = releaseVersions.filter((version) => semver.satisfies(version, range))
    const newest = matches.toSorted(semver.order).at(-1)
    if (newest === undefined) throw new Error(`No stable Node release matches '${spec}'`)
    newestVersions[spec] = newest
  }
  return newestVersions
}

/** Returns the versions `fnm list` shows as installed, leaving out the system one. */
export const parseInstalledVersions = (fnmListOutput: string): string[] =>
  fnmListOutput.split("\n").flatMap((line) => {
    const version = INSTALLED_VERSION.exec(line)?.groups?.["version"]
    return version === undefined ? [] : [version]
  })
