import { describe, expect, it } from "bun:test"

import { toHotkeyIds } from "#hosts/integrations/macos/defaults/hotkeys/shortcut-table.ts"

const toName = (label: string) => `DO_NOT_LOCALIZE: ${label}`

describe("toHotkeyIds", () => {
  it("should name nested hotkeys by their label, in ID order", () => {
    const table = [
      {
        name: toName("Spotlight"),
        elements: [
          { name: toName("Show Finder search window"), sybmolichotkey: 65 },
          { name: toName("More"), elements: [{ name: toName("Show Apps"), sybmolichotkey: 9 }] },
        ],
      },
    ]

    expect(Object.entries(toHotkeyIds(table))).toStrictEqual([
      ["showApps", "9"],
      ["showFinderSearchWindow", "65"],
    ])
  })

  it("should suffix a hotkey's slow and prefs versions", () => {
    const table = [
      { name: toName("All windows"), sybmolichotkey: 32, slow_sybmolichotkey: 34 },
      { name: toName("Decrease"), sybmolichotkey: 53, prefs_sybmolichotkey: 55 },
    ]

    expect(toHotkeyIds(table)).toStrictEqual({
      allWindows: "32",
      allWindowsSlow: "34",
      decrease: "53",
      decreasePrefs: "55",
    })
  })

  it("should refuse two hotkeys with one name", () => {
    const table = [
      { name: toName("Zoom"), sybmolichotkey: 1 },
      { name: toName("Zoom"), sybmolichotkey: 2 },
    ]

    expect(() => toHotkeyIds(table)).toThrow("Hotkeys 1 and 2 are both named 'zoom'")
  })
})
