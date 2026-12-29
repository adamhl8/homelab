import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

/** Sets AudioWrangler's settings. */
export const setupAudioWrangler = async (h: Host) => {
  await macosDefaults(
    h,
    {
      "io.mattgreen.AudioWrangler": {
        prependNewDevices: false,
        showMenuBarIcon: false,
      },
    },
    { label: "AudioWrangler" },
  )
}
