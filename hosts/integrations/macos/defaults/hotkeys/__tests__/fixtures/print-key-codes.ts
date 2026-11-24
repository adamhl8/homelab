import process from "node:process"

import { $ } from "bun"

import { lookUpKeyCodes } from "#hosts/integrations/macos/defaults/hotkeys/layout.ts"
import { OSASCRIPT, toJxa } from "#hosts/integrations/macos/shared/jxa.ts"

const script = toJxa(lookUpKeyCodes)
await $`${{ raw: OSASCRIPT }}`.env({ ...process.env, SCRIPT: script })
