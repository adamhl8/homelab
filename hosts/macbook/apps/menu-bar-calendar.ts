import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

/** Sets Menu Bar Calendar's settings. */
export const setupMenuBarCalendar = async (h: Host) => {
  await macosDefaults(
    h,
    {
      "com.sindresorhus.Menu-Bar-Calendar": {
        menuBarIcon: "date",
        useGoogleCalendar: true,
      },
    },
    { label: "Menu Bar Calendar" },
  )
}
