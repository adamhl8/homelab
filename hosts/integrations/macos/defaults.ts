import type { Host } from "tsinfra"

import { formatMisplacedKey, toMisplacedKeys } from "#hosts/integrations/macos/defaults/misplaced-keys.ts"
import { readPreferences, storedDefaultsSchema } from "#hosts/integrations/macos/defaults/read.ts"
import type { MacosDefaults } from "#hosts/integrations/macos/defaults/value.ts"
import { toCheckRecord, toReadKeys, toWrites } from "#hosts/integrations/macos/defaults/value.ts"
import { writePreferences } from "#hosts/integrations/macos/defaults/write.ts"
import { OSASCRIPT, toJxa } from "#hosts/integrations/macos/shared/jxa.ts"

/**
 * Sets each `defaults` key in `settings`, given as `{ domain: { key: value } }`, with `-currentHost` ones under
 * `currentHost`. A dict sets only its listed entries and leaves the rest of the stored dict alone. Every other value
 * replaces the stored one. Warns about a key that's set only in the host scope it isn't declared in.
 */
export const macosDefaults = async (h: Host, settings: MacosDefaults) => {
  const keys = toReadKeys(settings)

  return h.ensure("macOS defaults", {
    want: settings,
    check: async ({ read }) => {
      const script = toJxa(readPreferences, keys)
      const output = await read(OSASCRIPT, { env: { SCRIPT: script } })
      const validStored = storedDefaultsSchema.assert(output)
      const warnings = toMisplacedKeys(settings, validStored).map(formatMisplacedKey)
      for (const warning of warnings) h.log.warn(warning)
      return toCheckRecord(settings, validStored)
    },
    fix: async ({ exec }, { differing }) => {
      const writes = toWrites(settings, differing)
      const script = toJxa(writePreferences, writes)
      await exec(OSASCRIPT, { env: { SCRIPT: script } })
    },
  })
}
