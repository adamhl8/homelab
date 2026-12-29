import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

/** Sets Pure Paste's settings. */
export const setupPurePaste = async (h: Host) => {
  await macosDefaults(
    h,
    {
      "com.sindresorhus.Pure-Paste": {
        // Clear formatting with Opt-Cmd-V.
        KeyboardShortcuts_clearFormatting: '{"carbonKeyCode":9,"carbonModifiers":2304}',
        automaticallyClearFormatting: false,
        hideMenuBarIcon: true,
        trimLeadingAndTrailingWhitespace: true,
      },
    },
    { label: "Pure Paste" },
  )
}
