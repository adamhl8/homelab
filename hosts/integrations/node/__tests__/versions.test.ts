import { describe, expect, it } from "bun:test"
import path from "node:path"

import bun from "bun"

import { parseInstalledVersions, toNewestVersions } from "#hosts/integrations/node/versions.ts"

const RELEASE_INDEX = await bun.file(path.join(import.meta.dir, "fixtures/index.json")).text()

describe("toNewestVersions", () => {
  it("should resolve each spec to its newest stable release", () => {
    const versions = toNewestVersions(["latest", "22"], RELEASE_INDEX)

    expect(versions).toStrictEqual({ latest: "v26.13.1", "22": "v22.23.5" })
  })

  it("should resolve a minor version and a range", () => {
    const versions = toNewestVersions(["26.13", "<22"], RELEASE_INDEX)

    expect(versions).toStrictEqual({ "26.13": "v26.13.1", "<22": "v20.20.2" })
  })

  it("should throw for a spec no stable release matches", () => {
    expect(() => toNewestVersions(["27"], RELEASE_INDEX)).toThrow("No stable Node release matches '27'")
  })
})

describe("parseInstalledVersions", () => {
  it("should list installed versions and leave out the system one", () => {
    const output = "* v22.23.3\n* v26.13.1 default, latest\n* system"

    expect(parseInstalledVersions(output)).toStrictEqual(["v22.23.3", "v26.13.1"])
  })

  it("should list nothing when only the system version is there", () => {
    expect(parseInstalledVersions("* system")).toStrictEqual([])
  })
})
