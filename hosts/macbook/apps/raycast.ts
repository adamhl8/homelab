import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

/** Turns off the Spotlight hotkey, because Raycast uses the shortcut. */
export const setupRaycast = async (h: Host) => {
  await macosDefaults(
    h,
    {
      hotkeys: { showSpotlightSearch: { enabled: false } },
    },
    { label: "Raycast" },
  )
}
