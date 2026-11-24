import { describe, expect, it } from "bun:test"

import type { Hotkeys } from "#hosts/integrations/macos/defaults/hotkeys.ts"
import { toHotkeyDefaults } from "#hosts/integrations/macos/defaults/hotkeys.ts"

// Map characters to key codes the way a U.S. layout does.
const KEY_CODES = { "`": 50, " ": 49 }

const toEntries = (...args: Parameters<typeof toHotkeyDefaults>) =>
  toHotkeyDefaults(...args)["com.apple.symbolichotkeys"]?.["AppleSymbolicHotKeys"]

describe("toHotkeyDefaults", () => {
  it("should key each hotkey by its ID and leave out an omitted shortcut", () => {
    const entries = toEntries(
      { showSpotlightSearch: { enabled: false }, showFinderSearchWindow: { enabled: true } },
      {},
    )

    expect(entries).toStrictEqual({ "64": { enabled: false }, "65": { enabled: true } })
  })

  it("should write a shortcut the way macOS stores it", () => {
    const entries = toEntries(
      { askSiriAboutActiveWindow: { enabled: true, shortcut: ["control", "option", "command", "`"] } },
      KEY_CODES,
    )

    expect(entries).toStrictEqual({
      "263": { enabled: true, value: { type: "standard", parameters: [96, 50, 1_835_008] } },
    })
  })

  it("should set no modifiers for a bare character", () => {
    const entries = toEntries({ showSpotlightSearch: { enabled: true, shortcut: [" "] } }, KEY_CODES)

    expect(entries).toStrictEqual({
      "64": { enabled: true, value: { type: "standard", parameters: [32, 49, 0] } },
    })
  })

  it("should add modifiers in any order", () => {
    const ordered: Hotkeys = { showSpotlightSearch: { enabled: true, shortcut: ["option", "command", " "] } }
    const reversed: Hotkeys = { showSpotlightSearch: { enabled: true, shortcut: ["command", "option", " "] } }

    expect(toEntries(reversed, KEY_CODES)).toStrictEqual(toEntries(ordered, KEY_CODES))
  })

  it("should refuse an unknown hotkey", () => {
    // Assign first because the types only refuse an unknown name in an object literal.
    const hotkeys = { nope: { enabled: true }, showSpotlightSearch: { enabled: true } }

    expect(() => toEntries(hotkeys, {})).toThrow("Unknown hotkey 'nope'")
  })

  it("should refuse a character no key types", () => {
    const hotkeys: Hotkeys = { showSpotlightSearch: { enabled: true, shortcut: ["command", "q"] } }

    expect(() => toEntries(hotkeys, KEY_CODES)).toThrow(
      "No key types 'q' without Shift on this Mac, for shortcut 'command+q'",
    )
  })
})
