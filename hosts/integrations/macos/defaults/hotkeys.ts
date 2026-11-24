import { sumBy } from "es-toolkit"

import generatedIds from "#hosts/integrations/macos/defaults/hotkeys/ids.json" with { type: "json" }
import type { LayoutKeyCodes } from "#hosts/integrations/macos/defaults/hotkeys/layout.ts"
import type { DefaultsDict, DomainDefaults } from "#hosts/integrations/macos/defaults/value.ts"

const HOTKEY_IDS = {
  ...generatedIds,
  // Declare this one here because Apple's shortcut tables leave it out, which also means its name is unconfirmed.
  dictation: "164",
}

// Match the bits of `NSEventModifierFlags` in AppKit's `NSEvent.h`.
const MODIFIERS = {
  control: 2 ** 18,
  option: 2 ** 19,
  shift: 2 ** 17,
  command: 2 ** 20,
}

/** The macOS hotkeys to set, by the label System Settings gives them. */
export type Hotkeys = Partial<Record<HotkeyName, Hotkey>>

type HotkeyName = keyof typeof HOTKEY_IDS

// oxlint-disable-next-line typescript/consistent-type-definitions - an interface isn't assignable to `DefaultsDict`
type Hotkey = {
  enabled: boolean
  /**
   * The key combination: its modifiers, then the character that the key types without Shift on the host's keyboard
   * layout, like `/` for `?`. Leaves the current combination alone when omitted.
   */
  shortcut?: Shortcut
}

type Shortcut = [...modifiers: Modifier[], character: string]

type Modifier = keyof typeof MODIFIERS

export const HOTKEYS_DOMAIN = "com.apple.symbolichotkeys"

const isHotkeyName = (name: string): name is HotkeyName => Object.hasOwn(HOTKEY_IDS, name)

const toEntry = (hotkey: Hotkey, keyCodes: LayoutKeyCodes) => {
  const { enabled, shortcut } = hotkey
  if (shortcut === undefined) return { enabled }

  const character = shortcut.at(-1) ?? ""
  const characterCode = character.codePointAt(0)
  const keyCode = keyCodes[character]
  if (characterCode === undefined || keyCode === undefined)
    throw new Error(`No key types '${character}' without Shift on this Mac, for shortcut '${shortcut.join("+")}'`)

  const modifierNames = new Set(shortcut.slice(0, -1))
  const modifierFlags = Object.entries(MODIFIERS).filter(([name]) => modifierNames.has(name))
  const modifiers = sumBy(modifierFlags, ([, flag]) => flag)
  return { enabled, value: { type: "standard", parameters: [characterCode, keyCode, modifiers] } }
}

/** Returns the defaults that set `hotkeys`, with each shortcut's key code taken from `keyCodes`. */
export const toHotkeyDefaults = (hotkeys: Hotkeys, keyCodes: LayoutKeyCodes): DomainDefaults => {
  const entries = Object.entries(hotkeys).map(([name, hotkey]): [string, DefaultsDict] => {
    if (!isHotkeyName(name)) throw new Error(`Unknown hotkey '${name}'`)
    return [HOTKEY_IDS[name], toEntry(hotkey, keyCodes)]
  })
  return { [HOTKEYS_DOMAIN]: { AppleSymbolicHotKeys: Object.fromEntries(entries) } }
}
