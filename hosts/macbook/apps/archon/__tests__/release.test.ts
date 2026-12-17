import { describe, expect, it } from "bun:test"
import path from "node:path"

import bun from "bun"

import { parseDmgUrl } from "#hosts/macbook/apps/archon/release.ts"

const RELEASE_JSON = await bun.file(path.join(import.meta.dir, "fixtures/release.json")).text()

describe("parseDmgUrl", () => {
  it("should pick the release's .dmg", () => {
    expect(parseDmgUrl(RELEASE_JSON)).toBe(
      "https://github.com/RPGLogs/Uploaders-archon/releases/download/v9.7.90/archon-v9.7.90.dmg",
    )
  })

  it("should throw when the release has no .dmg", () => {
    const releaseJson = JSON.stringify({
      assets: [{ name: "archon.exe", browser_download_url: "https://example.com" }],
    })

    expect(() => parseDmgUrl(releaseJson)).toThrow("Archon's latest release has no .dmg")
  })
})
