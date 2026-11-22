import { describe, expect, it } from "bun:test"

import type { MacosDefaults } from "#hosts/integrations/macos/defaults/value.ts"
import { data, toCheckRecord, toDriftedKeys, toReadKeys } from "#hosts/integrations/macos/defaults/value.ts"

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

describe("toDriftedKeys", () => {
  it("should keep only the keys that differ in a changed domain", () => {
    const got = { flag: true, list: ["a", "b"], blob: { $data: "AAEC" } }
    expect(toDriftedKeys(SETTINGS, { "com.example": { got } })).toStrictEqual({
      anyHost: { "com.example": { list: ["b", "a"], hotkeys: SETTINGS["com.example"].hotkeys } },
      currentHost: {},
    })
  })

  it("should count a narrowed dict that matches as unchanged", () => {
    const got = { flag: false, list: ["b", "a"], blob: { $data: "AAEC" }, hotkeys: SETTINGS["com.example"].hotkeys }
    expect(toDriftedKeys(SETTINGS, { "com.example": { got } })).toStrictEqual({
      anyHost: { "com.example": { flag: true } },
      currentHost: {},
    })
  })

  it("should count 1 and true as different", () => {
    const got = { flag: 1, list: ["b", "a"], blob: { $data: "AAEC" }, hotkeys: SETTINGS["com.example"].hotkeys }
    expect(toDriftedKeys(SETTINGS, { "com.example": { got } })).toStrictEqual({
      anyHost: { "com.example": { flag: true } },
      currentHost: {},
    })
  })

  it("should take the currentHost drift from its own entry", () => {
    const got = { "com.example": { tap: 0 } }
    expect(toDriftedKeys(SETTINGS, { currentHost: { got } })).toStrictEqual({
      anyHost: {},
      currentHost: { "com.example": { tap: 1 } },
    })
  })

  it("should drop a domain with nothing drifted", () => {
    const got = { "com.example": { tap: 1 } }
    expect(toDriftedKeys(SETTINGS, { currentHost: { got } })).toStrictEqual({ anyHost: {}, currentHost: {} })
  })
})
