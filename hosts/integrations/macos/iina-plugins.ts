import { type } from "arktype"
import type { Host } from "tsinfra"

import { parseAssetUrl } from "#hosts/lib/github-release.ts"

const PLUGINS_DIR = "$HOME/Library/Application Support/com.colliderli.iina/plugins"
// IINA names an installed plugin's folder after its identifier.
// It links a plugin in development as `.iinaplugin-dev` instead.
const PLUGIN_EXTENSION = ".iinaplugin"
// The folder of the plugin in the `IDENTIFIER` variable.
const PLUGIN_DIR = `${PLUGINS_DIR}/$IDENTIFIER${PLUGIN_EXTENSION}`

const pluginInfoSchema = type("string.json.parse").to({ identifier: "string", version: "string" })

/**
 * Makes IINA's plugins exactly the ones in `repos`, like `iina/plugin-opensub`, on their latest version, because IINA
 * doesn't update them by itself. It removes the rest, and leaves plugins linked for development alone. IINA loads
 * plugins when it opens, and runs only the ones whose `PluginEnabled.<identifier>` default is true.
 */
export const iinaPlugins = async (h: Host, repos: string[]) => {
  // Keep IINA from installing its own plugins when it first opens, which it skips once this file exists.
  await h.file("~/Library/Application Support/com.colliderli.iina/.installedDefaultPlugins", "")

  const reposByIdentifier: Record<string, string> = {}
  const latestVersions: Record<string, string> = {}
  for (const repo of repos) {
    // Read `Info.json` from `main`, because that's where IINA looks for a new version.
    const infoJson = await h.read(`curl -fsSL https://raw.githubusercontent.com/${repo}/main/Info.json`)
    const { identifier, version } = pluginInfoSchema.assert(infoJson)
    reposByIdentifier[identifier] = repo
    latestVersions[identifier] = version
  }

  return h.ensure("IINA plugins", {
    want: latestVersions,
    check: async ({ inspect }) => {
      // Use `inspect`, because `ls` fails before IINA first makes the folder.
      const { stdout: fileNames } = await inspect(`ls "${PLUGINS_DIR}"`)
      const identifiers = fileNames
        .split("\n")
        .filter((fileName) => fileName.endsWith(PLUGIN_EXTENSION))
        .map((fileName) => fileName.slice(0, -PLUGIN_EXTENSION.length))

      const installedVersions: Record<string, string> = {}
      for (const identifier of identifiers) {
        // Use `inspect`, so a plugin with a broken `Info.json` gets replaced or removed instead of failing the check.
        const { stdout: infoJson } = await inspect(`cat "${PLUGIN_DIR}/Info.json"`, { env: { IDENTIFIER: identifier } })
        const pluginInfo = pluginInfoSchema(infoJson)
        installedVersions[identifier] = pluginInfo instanceof type.errors ? "unknown" : pluginInfo.version
      }
      return installedVersions
    },
    fix: async ({ exec }, { unmet, extra }) => {
      const outdatedPlugins = Object.entries(reposByIdentifier).filter(([identifier]) =>
        Object.hasOwn(unmet, identifier),
      )
      for (const [identifier, repo] of outdatedPlugins) {
        const releaseJson = await exec(`curl -fsSL https://api.github.com/repos/${repo}/releases/latest`)
        const packageUrl = parseAssetUrl(releaseJson, ".iinaplgz")

        // Unpack before removing the old version, so a failed download leaves it in place.
        const tempDir = await exec("mktemp -d")
        await exec(`curl -fsSL -o "${tempDir}/plugin.zip" "$URL"`, { env: { URL: packageUrl } })
        await exec(`unzip -q "${tempDir}/plugin.zip" -d "${tempDir}/plugin"`)
        await exec(`mkdir -p "${PLUGINS_DIR}"`)
        await exec(`rm -rf "${PLUGIN_DIR}"`, { env: { IDENTIFIER: identifier } })
        await exec(`mv "${tempDir}/plugin" "${PLUGIN_DIR}"`, { env: { IDENTIFIER: identifier } })
        await exec(`rm -rf "${tempDir}"`)
      }

      for (const identifier of Object.keys(extra))
        await exec(`rm -rf "${PLUGIN_DIR}"`, { env: { IDENTIFIER: identifier } })
    },
  })
}
