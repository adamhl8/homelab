import { describe, expect, it } from "bun:test"

import { suggestNames } from "#hosts/macbook/files/pi/extensions/workflow/names.ts"

const NAMES = ["one", "One_more", "two"]

describe("suggestNames", () => {
  it.each([
    ["all names when nothing is typed", "", NAMES],
    ["the names that start with what's typed, whatever their case", "ON", ["one", "One_more"]],
    ["nothing when a name is complete, even when a longer one starts the same way", "ONE", []],
    ["nothing when no name matches", "ne", []],
  ])("should suggest %s", (_case, typedName, expected) => {
    expect(suggestNames(NAMES, typedName)).toStrictEqual(expected)
  })
})
