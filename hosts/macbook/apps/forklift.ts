import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

/** Sets ForkLift's settings, and sends Reveal in Finder to it. */
export const setupForkLift = async (h: Host) => {
  await macosDefaults(
    h,
    {
      // Folders still open in Finder, because macOS lets only Finder handle them.
      NSGlobalDomain: { NSFileViewer: "com.binarynights.ForkLift" },
      "com.binarynights.ForkLift": {
        // Show only these toolbar items. `teminal` is ForkLift's own spelling.
        "NSToolbar Configuration Toolbar": {
          "TB Item Identifiers": [
            "backForward",
            "refresh",
            "viewMode",
            "groupBy",
            "teminal",
            "NSToolbarFlexibleSpaceItem",
            "search",
          ],
        },
        // Open terminals in Ghostty.
        TerminalApplication: 5,
        alwaysShowTabbar: true,
        cloudSync: false,
        handleArchives: false,
        listViewAlternatingBackground: true,
        listViewNameColumnSizing: true,
        restoreTabs: false,
        // Skip the setup screen, which turns on iCloud sync by default.
        setupDone: true,
      },
    },
    { label: "ForkLift" },
  )
}
