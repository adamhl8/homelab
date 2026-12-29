import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"

/** Moves the Siri hotkey off its default, Cmd-Shift-Space, because 1Password's Quick Access uses that. */
export const setup1Password = async (h: Host) => {
  await macosDefaults(
    h,
    {
      hotkeys: {
        askSiriAboutActiveWindow: { enabled: true, shortcut: ["control", "option", "command", "`"] },
      },
    },
    { label: "1Password" },
  )
}
