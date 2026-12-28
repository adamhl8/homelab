import type { Host } from "tsinfra"
import { hostname } from "tsinfra/integrations/hostname"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"
import { dockApps } from "tsinfra/integrations/macos/dock"
import { fileHandlers } from "tsinfra/integrations/macos/file-handlers"
import { powerSettings } from "tsinfra/integrations/macos/power"
import { wallpaper } from "tsinfra/integrations/macos/wallpaper"
import { printers } from "tsinfra/integrations/printers"

import { linkFiles } from "#hosts/integrations/files.ts"
import { removeStaleLoginItems } from "#hosts/integrations/macos/login-items.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"
import type { SetupOptions } from "#hosts/lib/setup-options.ts"
import { MACOS_DEFAULTS } from "#hosts/macbook/macos/defaults.ts"
import { readFileHandlers } from "#hosts/macbook/macos/file-handlers.ts"
import { PRINTERS } from "#hosts/macbook/macos/printers.ts"

const MACOS = `${MACBOOK}/macos`

/** Sets up macOS itself. `needs` is the steps that install the apps in the Dock and the file handlers. */
export const setupMacos = async (h: Host, options: SetupOptions) => {
  const { needs } = options

  await hostname(h, "adam-macbook", { displayName: "Adam’s MacBook Pro" })

  await dockApps(
    h,
    [
      "/Applications/ForkLift.app",
      "/Applications/Zen.app",
      "/Applications/Obsidian.app",
      "/Applications/Zed.app",
      "/Applications/Ghostty.app",
      "/Applications/Discord.app",
      "/Applications/Slack.app",
    ],
    { needs },
  )

  // Keep the Mac awake at full power on AC, and sleep the display fast on battery.
  await powerSettings(h, {
    ac: { sleep: 0, displaysleep: 10, powermode: 2 },
    battery: { displaysleep: 2, powermode: 0 },
  })

  await wallpaper(h, `${MACOS}/wallpaper.jpg`)

  await linkFiles(h, { "~/Library/KeyBindings/DefaultKeyBinding.dict": `${MACOS}/DefaultKeyBinding.dict` })

  // Check for the queue first, because the printer only has to be on when `printers` adds it.
  await h.manual("Turn on the printer", {
    want: true,
    check: 'lpstat -v Canon_TS6400_series || ippfind -T 3 "Canon TS6400 series._ipps._tcp.local."',
    prompt: "Turn on the Canon printer, so it can be found on the network and added.",
    autoVerify: true,
  })
  await printers(h, PRINTERS, { default: "Canon_TS6400_series" })

  const defaultsResult = await macosDefaults(h, MACOS_DEFAULTS)

  // Leave out folders, because macOS lets only Finder handle them.
  // `NSFileViewer` in `MACOS_DEFAULTS` sends Reveal in Finder to ForkLift instead.
  const handlersResult = await fileHandlers(h, await readFileHandlers(h), { needs })

  // Leave AltTab and Shottr running because `killall` doesn't relaunch them, and they read defaults on launch.
  await h.run("Restart Dock, Finder, and Control Center", {
    after: [defaultsResult, handlersResult],
    command: async ({ inspect }) => {
      // Use `inspect` because `killall` exits 1 for an app that isn't running.
      for (const app of ["Dock", "Finder", "ControlCenter"]) await inspect(`killall ${app}`)
    },
  })

  await removeStaleLoginItems(h)
}
