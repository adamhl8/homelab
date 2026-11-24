import { mergeWith } from "es-toolkit"
import type { Host } from "tsinfra"

import { HOTKEYS_DOMAIN, toHotkeyDefaults } from "#hosts/integrations/macos/defaults/hotkeys.ts"
import type { LayoutKeyCodes } from "#hosts/integrations/macos/defaults/hotkeys/layout.ts"
import { layoutKeyCodesSchema, lookUpKeyCodes } from "#hosts/integrations/macos/defaults/hotkeys/layout.ts"
import { formatMisplacedKey, toMisplacedKeys } from "#hosts/integrations/macos/defaults/misplaced-keys.ts"
import { readPreferences, storedDefaultsSchema } from "#hosts/integrations/macos/defaults/read.ts"
import type { MacosDefaults, PlainDefaults } from "#hosts/integrations/macos/defaults/value.ts"
import { toCheckRecord, toReadKeys, toScopedDomains } from "#hosts/integrations/macos/defaults/value.ts"
import { writePreferences } from "#hosts/integrations/macos/defaults/write.ts"
import { OSASCRIPT, toJxa } from "#hosts/integrations/macos/shared/jxa.ts"

const ACTIVATE_SETTINGS =
  "/System/Library/PrivateFrameworks/SystemAdministration.framework/Resources/activateSettings -u"

const readKeyCodes = async (h: Host): Promise<LayoutKeyCodes> => {
  const script = toJxa(lookUpKeyCodes)
  const output = await h.read(OSASCRIPT, { env: { SCRIPT: script } })
  return layoutKeyCodesSchema.assert(output)
}

// Replace arrays whole because `mergeWith` would combine them item by item.
const replaceArray = (_raw: unknown, value: unknown) => (Array.isArray(value) ? value : undefined)

const resolveHotkeys = async (h: Host, settings: MacosDefaults): Promise<PlainDefaults> => {
  const { hotkeys, ...plainDefaults } = settings
  if (hotkeys === undefined) return plainDefaults
  const hasShortcut = Object.values(hotkeys).some(({ shortcut }) => shortcut !== undefined)
  const keyCodes = hasShortcut ? await readKeyCodes(h) : {}
  return mergeWith(structuredClone(plainDefaults), toHotkeyDefaults(hotkeys, keyCodes), replaceArray)
}

/**
 * Sets each `defaults` key in `settings`, given as `{ domain: { key: value } }`, with `-currentHost` ones under
 * `currentHost`. A dict sets only its listed entries, at every level, and leaves the rest of the stored dict alone.
 * `null` removes a key, and every other value replaces the stored one. Warns about a key that's set only in the host
 * scope it isn't declared in.
 *
 * `hotkeys` sets macOS hotkeys by name, and wins over the same hotkey under `com.apple.symbolichotkeys`.
 */
export const macosDefaults = async (h: Host, settings: MacosDefaults) => {
  const plainDefaults = await resolveHotkeys(h, settings)
  const keys = toReadKeys(plainDefaults)

  return h.ensure("macOS defaults", {
    want: plainDefaults,
    check: async ({ read }) => {
      const script = toJxa(readPreferences, keys)
      const output = await read(OSASCRIPT, { env: { SCRIPT: script } })
      const validStored = storedDefaultsSchema.assert(output)
      const warnings = toMisplacedKeys(plainDefaults, validStored).map(formatMisplacedKey)
      for (const warning of warnings) h.log.warn(warning)
      return toCheckRecord(plainDefaults, validStored)
    },
    fix: async ({ exec }, { unmet }) => {
      const writes = toScopedDomains(unmet)
      const script = toJxa(writePreferences, writes)
      await exec(OSASCRIPT, { env: { SCRIPT: script } })
      // Apply changed hotkeys now, because macOS otherwise picks them up at the next login.
      if (Object.hasOwn(writes.anyHost, HOTKEYS_DOMAIN)) await exec(ACTIVATE_SETTINGS)
    },
  })
}
