import type { Host } from "tsinfra"
import { data, macosDefaults } from "tsinfra/integrations/macos/defaults"

// Hold Cmd. Set both because AltTab reads the shortcut from `secureData`, an archive of it.
const ALT_TAB_HOLD_COMMAND = {
  string: "⌘",
  secureData: data(
    "YnBsaXN0MDDUAQIDBAUGBwpYJHZlcnNpb25ZJGFyY2hpdmVyVCR0b3BYJG9iamVjdHMSAAGGoF8QD05TS2V5ZWRBcmNoaXZlctEICVRyb290gAGlCwwZGhtVJG51bGzWDQ4PEBESExQVFBcUXW1vZGlmaWVyRmxhZ3NfEBtjaGFyYWN0ZXJzSWdub3JpbmdNb2RpZmllcnNWJGNsYXNzWmNoYXJhY3RlcnNXa2V5Q29kZVd2ZXJzaW9ugAOAAIAEgACAAoAAEf//EgAQAADSHB0eH1okY2xhc3NuYW1lWCRjbGFzc2VzWlNSU2hvcnRjdXSiHiBYTlNPYmplY3QIERokKTI3SUxRU1lfbHqYn6qyury+wMLExsnO097n8vUAAAAAAAABAQAAAAAAAAAhAAAAAAAAAAAAAAAAAAAA/g==",
  ),
}

/** Sets AltTab's settings, and turns off the macOS hotkey that uses its shortcut. */
export const setupAltTab = async (h: Host) => {
  // Leave AltTab running because `killall` doesn't relaunch it. It reads its defaults on launch.
  await macosDefaults(
    h,
    {
      hotkeys: { moveFocusToNextWindow: { enabled: false } },
      // Keep AltTab's values as strings because AltTab writes string-typed defaults.
      "com.lwouis.alt-tab-macos": {
        // Show titles instead of thumbnails.
        appearanceStyle: "2",
        holdShortcut: ALT_TAB_HOLD_COMMAND,
        holdShortcut2: ALT_TAB_HOLD_COMMAND,
        menubarIconShown: "false",
        showHiddenWindows: "2",
        showHiddenWindows2: "2",
        showMinimizedWindows: "2",
        showMinimizedWindows2: "2",
        // Show the app's name and the window's title.
        showTitles: "2",
        spacesToShow: "1",
        spacesToShow2: "1",
      },
    },
    { label: "AltTab" },
  )
}
