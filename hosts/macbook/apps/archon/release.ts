import { type } from "arktype"

const releaseSchema = type("string.json.parse").to({
  assets: type({ name: "string", browser_download_url: "string" }).array(),
})

/** Returns the URL of the `.dmg` in a GitHub release, given the release's JSON from the GitHub API. */
export const parseDmgUrl = (releaseJson: string) => {
  const validRelease = releaseSchema.assert(releaseJson)
  const dmg = validRelease.assets.find(({ name }) => name.endsWith(".dmg"))
  if (dmg === undefined) throw new Error("Archon's latest release has no .dmg")
  return dmg.browser_download_url
}
