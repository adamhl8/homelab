import path from "node:path"

import { type } from "arktype"
import type { Host, Platform } from "tsinfra"

const FONTS_DIRS: Record<Platform, string> = { darwin: "~/Library/Fonts", linux: "~/.local/share/fonts" }
// Use `shasum` on macOS because it has no `sha256sum` out of the box.
const HASH_COMMANDS: Record<Platform, string> = { darwin: "shasum -a 256", linux: "sha256sum" }
// Matches a `shasum` or `sha256sum` line, like `50f83fdd...  /Users/adam/Library/Fonts/IosevkaNerdFont-Regular.ttf`.
const SHASUM_LINE = /^(?<hash>[0-9a-f]{64})\s+(?<file>\S+)$/v

const releaseSchema = type("string.json.parse").to({
  assets: type({ name: "string", digest: "string", browser_download_url: "string" }).array(),
})

interface GithubFontsOptions {
  /** Raises GitHub's rate limit from 60 to 5,000 requests an hour. */
  githubToken: string
}

/** Installs the `.ttf` files from the latest release of `repo`, and replaces any that are out of date. */
export const githubFonts = async (h: Host, repo: string, options: GithubFontsOptions) => {
  const { githubToken } = options
  const { platform } = h.facts
  const fontsDir = FONTS_DIRS[platform]
  // Read the public releases API with `curl`, because `gh` needs a login even for a public repo.
  const releaseJson = await h.read(
    `curl -fsSL -H "Authorization: Bearer $GITHUB_TOKEN" https://api.github.com/repos/${repo}/releases/latest`,
    { secretEnv: { GITHUB_TOKEN: githubToken } },
  )
  const validRelease = releaseSchema.assert(releaseJson)
  const fonts = validRelease.assets.filter(({ name }) => name.endsWith(".ttf"))

  // GitHub reports each asset's digest as `sha256:<hash>`.
  const latestDigests: Record<string, string> = Object.fromEntries(fonts.map(({ name, digest }) => [name, digest]))
  const downloadUrls: Record<string, string> = Object.fromEntries(
    fonts.map(({ name, browser_download_url: url }) => [name, url]),
  )
  const names = Object.keys(latestDigests)
  const wanted = Object.fromEntries(names.map((name) => [name, "latest"]))
  const files = names.map((name) => `${fontsDir}/${name}`)

  return h.ensure(`Fonts from ${repo}`, {
    want: wanted,
    // Use `inspect` because the hash command exits non-zero when a file is missing, and still hashes the rest.
    // Leave out a missing file, so it shows as missing.
    check: async ({ inspect }) => {
      const { stdout } = await inspect(`${HASH_COMMANDS[platform]} ${files.join(" ")}`)

      return Object.fromEntries(
        stdout.split("\n").flatMap((line) => {
          const { hash, file } = SHASUM_LINE.exec(line)?.groups ?? {}
          if (!hash || !file) return []
          const name = path.basename(file)
          return [[name, latestDigests[name] === `sha256:${hash}` ? "latest" : "outdated"]]
        }),
      )
    },
    fix: async ({ exec }, { unmet }) => {
      for (const name of Object.keys(unmet)) {
        const url = downloadUrls[name]
        if (url === undefined) continue
        await exec(`curl -fsSL --create-dirs -o ${fontsDir}/"$NAME" "$URL"`, { env: { NAME: name, URL: url } })
      }
    },
  })
}
