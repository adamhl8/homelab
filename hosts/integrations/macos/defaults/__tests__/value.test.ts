// oxlint-disable unicorn/no-null - `null` is how a setting removes a key
import { describe, expect, it } from "bun:test"

import type { MacosDefaults } from "#hosts/integrations/macos/defaults/value.ts"
import { data, toCheckRecord, toReadKeys } from "#hosts/integrations/macos/defaults/value.ts"

const SETTINGS = {
  "com.example": {
    flag: true,
    list: ["b", "a"],
    blob: data("AAEC"),
    hotkeys: { "64": { enabled: false }, "65": { enabled: false } },
  },
  currentHost: { "com.example": { tap: 1 } },
} satisfies MacosDefaults

const ANY_HOST_SETTINGS = { "com.example": SETTINGS["com.example"] } satisfies MacosDefaults

describe("data", () => {
  it("should accept base64 wrapped across lines, the way defaults export prints it", () => {
    expect(data("AA\n\tEC")).toStrictEqual(data("AAEC"))
  })

  it("should refuse invalid base64", () => {
    expect(() => data("not base64!")).toThrow("Invalid base64 data 'not base64!'")
  })
})

describe("toReadKeys", () => {
  it("should list each domain's keys by host scope", () => {
    expect(toReadKeys(SETTINGS)).toStrictEqual({
      anyHost: { "com.example": ["flag", "list", "blob", "hotkeys"] },
      currentHost: { "com.example": ["tap"] },
    })
  })
})

describe("toCheckRecord", () => {
  it("should keep every wanted domain and leave out unset keys", () => {
    expect(toCheckRecord(SETTINGS, { anyHost: {}, currentHost: {} })).toStrictEqual({
      "com.example": {},
      currentHost: { "com.example": {} },
    })
  })

  it("should leave out currentHost when nothing is declared under it", () => {
    expect(toCheckRecord(ANY_HOST_SETTINGS, { anyHost: {}, currentHost: {} })).toStrictEqual({ "com.example": {} })
  })

  it("should read the currentHost values from the current host scope", () => {
    const stored = { anyHost: { "com.example": { tap: 2 } }, currentHost: { "com.example": { tap: 1 } } }
    expect(toCheckRecord(SETTINGS, stored)).toStrictEqual({
      "com.example": {},
      currentHost: { "com.example": { tap: 1 } },
    })
  })

  it("should narrow a stored dict to the listed entries", () => {
    const hotkeys = { "64": { enabled: true }, "99": { enabled: true } }
    const stored = { anyHost: { "com.example": { hotkeys } }, currentHost: {} }
    expect(toCheckRecord(ANY_HOST_SETTINGS, stored)).toStrictEqual({
      "com.example": { hotkeys: { "64": { enabled: true } } },
    })
  })

  it("should narrow a nested dict to the listed entries", () => {
    const hotkeys = { "64": { enabled: false, value: { type: "standard" } } }
    const stored = { anyHost: { "com.example": { hotkeys } }, currentHost: {} }
    expect(toCheckRecord(ANY_HOST_SETTINGS, stored)).toStrictEqual({
      "com.example": { hotkeys: { "64": { enabled: false } } },
    })
  })

  it("should report null for a key that's wanted removed and unset", () => {
    const settings = { "com.example": { gone: null, dict: { stale: null } } } satisfies MacosDefaults
    const stored = { anyHost: { "com.example": { dict: { kept: 1 } } }, currentHost: {} }
    expect(toCheckRecord(settings, stored)).toStrictEqual({ "com.example": { gone: null, dict: { stale: null } } })
  })

  it("should report the stored value of a key that's wanted removed", () => {
    const settings = { "com.example": { gone: null } } satisfies MacosDefaults
    const stored = { anyHost: { "com.example": { gone: { nested: 1 } } }, currentHost: {} }
    expect(toCheckRecord(settings, stored)).toStrictEqual({ "com.example": { gone: { nested: 1 } } })
  })

  it("should report an unset dict's removals as done", () => {
    const settings = { "com.example": { dict: { nested: { stale: null } } } } satisfies MacosDefaults
    expect(toCheckRecord(settings, { anyHost: {}, currentHost: {} })).toStrictEqual(settings)
  })

  it("should leave out an unset dict that's wanted empty", () => {
    const settings = { "com.example": { dict: {} } } satisfies MacosDefaults
    expect(toCheckRecord(settings, { anyHost: {}, currentHost: {} })).toStrictEqual({ "com.example": {} })
  })

  it("should pass a stored non-dict through for a wanted dict", () => {
    const stored = { anyHost: { "com.example": { hotkeys: "oops" } }, currentHost: {} }
    expect(toCheckRecord(ANY_HOST_SETTINGS, stored)).toStrictEqual({ "com.example": { hotkeys: "oops" } })
  })

  it("should not narrow data", () => {
    const stored = { anyHost: { "com.example": { blob: { $data: "AAEC" } } }, currentHost: {} }
    expect(toCheckRecord(ANY_HOST_SETTINGS, stored)).toStrictEqual({ "com.example": { blob: { $data: "AAEC" } } })
  })

  it("should pass stored types through unchanged", () => {
    const stored = { anyHost: { "com.example": { flag: 1, list: ["a", "b"] } }, currentHost: {} }
    expect(toCheckRecord(ANY_HOST_SETTINGS, stored)).toStrictEqual({ "com.example": { flag: 1, list: ["a", "b"] } })
  })
})
