import { type } from "arktype"

const releaseSchema = type("string.json.parse").to({
  assets: type({ name: "string", browser_download_url: "string" }).array(),
})

/**
 * Returns the URL of the first asset with `extension`, like `.dmg`, in a GitHub release, given the release's JSON from
 * the GitHub API.
 */
export const parseAssetUrl = (releaseJson: string, extension: string) => {
  const validRelease = releaseSchema.assert(releaseJson)
  const asset = validRelease.assets.find(({ name }) => name.endsWith(extension))
  if (asset === undefined) throw new Error(`The release has no '${extension}' asset`)
  return asset.browser_download_url
}
