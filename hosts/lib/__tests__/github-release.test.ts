import { describe, expect, it } from "bun:test"
import path from "node:path"

import bun from "bun"

import { parseAssetUrl } from "#hosts/lib/github-release.ts"

const RELEASE_JSON = await bun.file(path.join(import.meta.dir, "fixtures/release.json")).text()

describe("parseAssetUrl", () => {
  it("should pick the asset with the extension", () => {
    expect(parseAssetUrl(RELEASE_JSON, ".dmg")).toBe(
      "https://github.com/RPGLogs/Uploaders-archon/releases/download/v9.7.90/archon-v9.7.90.dmg",
    )
  })

  it("should throw when no asset has the extension", () => {
    expect(() => parseAssetUrl(RELEASE_JSON, ".iinaplgz")).toThrow("The release has no '.iinaplgz' asset")
  })
})
