import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

/** Sets Proton VPN's settings. */
export const setupProtonVpn = async (h: Host) => {
  await macosDefaults(
    h,
    {
      "ch.protonvpn.mac": {
        // Turn on the kill switch.
        Firewall: true,
        // Turn off NetShield for the `adamhl` account.
        NetShieldadamhl: 0,
      },
    },
    { label: "Proton VPN" },
  )
}
