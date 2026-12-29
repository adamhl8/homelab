import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

import { linkFiles } from "#hosts/integrations/files.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"

const LINEARMOUSE = `${MACBOOK}/apps/linearmouse`

/** Links LinearMouse's mouse settings, and sets its app settings. */
export const setupLinearMouse = async (h: Host) => {
  await linkFiles(h, {
    "~/Library/Application Support/linearmouse/linearmouse.json": `${LINEARMOUSE}/linearmouse.json`,
  })

  await macosDefaults(
    h,
    {
      "com.lujjjh.LinearMouse": {
        // Check for updates without asking first.
        SUEnableAutomaticChecks: true,
        // Hide the menu bar icon. The value is JSON, so it has its own quotes.
        menuBarVisibilityMode: '"never"',
        // Skip a migration that resets `menuBarVisibilityMode` on the first launch.
        menuBarVisibilityModeMigrationCompleted: true,
        showInDock: false,
      },
    },
    { label: "LinearMouse" },
  )
}
