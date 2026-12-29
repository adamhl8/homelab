import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

/** Sets Shottr's settings, and turns off the macOS screenshot hotkeys it replaces. */
export const setupShottr = async (h: Host) => {
  // Leave Shottr running because `killall` doesn't relaunch it. It reads its defaults on launch.
  await macosDefaults(
    h,
    {
      hotkeys: {
        savePictureOfScreenAsAFile: { enabled: false },
        copyPictureOfScreenToTheClipboard: { enabled: false },
        savePictureOfSelectedAreaAsAFile: { enabled: false },
        copyPictureOfSelectedAreaToTheClipboard: { enabled: false },
      },
      "cc.ffitch.shottr": {
        // Capture an area with Cmd-Shift-4.
        KeyboardShortcuts_area: '{"carbonModifiers":768,"carbonKeyCode":21}',
        // Capture the full screen with Cmd-Shift-2.
        KeyboardShortcuts_fullscreen: '{"carbonModifiers":768,"carbonKeyCode":19}',
        // Start a scrolling capture with Opt-Shift-4.
        KeyboardShortcuts_scrolling: '{"carbonModifiers":2560,"carbonKeyCode":21}',
        // Capture the active window with Cmd-Shift-3.
        KeyboardShortcuts_window: '{"carbonModifiers":768,"carbonKeyCode":20}',
        afterGrabCopy: true,
        afterGrabSave: true,
        afterGrabShow: false,
        defaultFolder: "/Users/adam/Documents",
        // Hide the splash screen.
        showIntro: 0,
        showMenubarIcon: 0,
      },
    },
    { label: "Shottr" },
  )
}
