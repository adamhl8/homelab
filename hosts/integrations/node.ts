import type { Host, StepNeeds } from "tsinfra"

import { parseInstalledVersions, toNewestVersions } from "#hosts/integrations/node/versions.ts"

const RELEASE_INDEX_URL = "https://nodejs.org/dist/index.json"

interface NodeVersionsOptions {
  /** The spec whose version `fnm` uses by default. It must be one of the specs. */
  default: string
  /** The steps that install `fnm`. The plan waits for them instead of failing when `fnm` isn't there yet. */
  needs?: StepNeeds
}

/**
 * Makes the Node versions `fnm` has installed exactly the newest stable release for each spec, and removes the rest. A
 * spec is `latest`, or a version or range like `22`.
 */
export const nodeVersions = async (h: Host, specs: string[], options: NodeVersionsOptions) => {
  const { default: defaultSpec, needs = [] } = options

  // Read the index with `curl`, because a fresh Mac has it before brew installs `fnm`.
  const releaseIndex = await h.read(`curl -fsSL ${RELEASE_INDEX_URL}`)
  const newestVersions = toNewestVersions(specs, releaseIndex)
  const defaultVersion = newestVersions[defaultSpec]
  if (defaultVersion === undefined) throw new Error(`The default, '${defaultSpec}', isn't one of the specs`)

  const versionsResult = await h.ensure("Node versions", {
    needs,
    want: new Set(Object.values(newestVersions)),
    check: async ({ read }) => {
      const fnmListOutput = await read("fnm list")
      return new Set(parseInstalledVersions(fnmListOutput))
    },
    fix: async ({ exec }, { missing, extra }) => {
      for (const version of missing) await exec(`fnm install ${version}`)
      for (const version of extra) await exec(`fnm uninstall ${version}`)
    },
  })

  await h.ensure("Default Node version", {
    needs: [...needs, versionsResult],
    want: defaultVersion,
    // Use `inspect`, because `fnm default` exits 1 before a default is set.
    check: async ({ inspect }) => {
      const { stdout } = await inspect("fnm default")
      return stdout
    },
    fix: `fnm default ${defaultVersion}`,
  })

  return versionsResult
}
