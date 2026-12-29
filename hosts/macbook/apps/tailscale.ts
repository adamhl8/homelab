import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

/** Sets Tailscale's settings. */
export const setupTailscale = async (h: Host) => {
  await macosDefaults(
    h,
    {
      "io.tailscale.ipn.macsys": {
        HideDockIcon: true,
        TailscaleStartOnLogin: true,
      },
    },
    { label: "Tailscale" },
  )
}
