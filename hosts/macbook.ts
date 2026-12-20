import path from "node:path"

import { host, PRIVATE_DIRECTORY_MODE } from "tsinfra"
import { brewPackages } from "tsinfra/integrations/brew"
import { bunGlobals } from "tsinfra/integrations/bun"
import { hostname } from "tsinfra/integrations/hostname"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"
import { dockApps } from "tsinfra/integrations/macos/dock"
import { fileHandlers } from "tsinfra/integrations/macos/file-handlers"
import { powerSettings } from "tsinfra/integrations/macos/power"
import { wallpaper } from "tsinfra/integrations/macos/wallpaper"

import { binScripts, linkFiles } from "#hosts/integrations/files.ts"
import { fish } from "#hosts/integrations/fish.ts"
import { iosevkaFonts } from "#hosts/integrations/fonts.ts"
import { gitConfig } from "#hosts/integrations/git.ts"
import { removeStaleLoginItems } from "#hosts/integrations/macos/login-items.ts"
import { nodeVersions } from "#hosts/integrations/node.ts"
import { piSkills } from "#hosts/integrations/pi-skills.ts"
import { sshKeys } from "#hosts/integrations/ssh.ts"
import { HOSTS, REPO } from "#hosts/lib/paths.ts"
import { secret } from "#hosts/lib/sops.ts"
import { installArchon } from "#hosts/macbook/apps/archon.ts"
import { installTinkerTool } from "#hosts/macbook/apps/tinkertool.ts"
import { BREW_PACKAGES } from "#hosts/macbook/brew.ts"
import { DOTFILES } from "#hosts/macbook/dotfiles.ts"
import { readFileHandlers } from "#hosts/macbook/file-handlers.ts"
import { MACOS_DEFAULTS } from "#hosts/macbook/macos-defaults.ts"

export default host(
  { name: "macbook", target: "@local", sudo: { password: await secret("homelab_password") } },
  async (h) => {
    await hostname(h, "adam-macbook", { displayName: "Adam’s MacBook Pro" })

    // Install brew packages first because later steps use what they install, like `fnm`, `fish`, and the apps.
    const brewResult = await brewPackages(h, BREW_PACKAGES, { upgrade: true, greedy: true, force: true })

    const bunResult = await bunGlobals(h, [
      "@adamhl8/bask",
      "tsinfra",
      "@adamhl8/declutter",
      "delete-refs",
      "pnpm@11",
      "turbo",
      "@earendil-works/pi-coding-agent",
      "skills",
    ])

    await piSkills(
      h,
      { arktype: "arktypeio/arktype", "gh-stack": "github/gh-stack", "openscreen-demo": "getopenscreen/openscreen" },
      { needs: [bunResult] },
    )

    await nodeVersions(h, ["latest", "22"], { default: "latest", needs: [brewResult] })

    await iosevkaFonts(h, { githubToken: await secret("gh_token") })

    await installTinkerTool(h)
    await installArchon(h)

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
      { needs: [brewResult] },
    )

    // Keep the Mac awake at full power on AC, and sleep the display fast on battery.
    await powerSettings(h, {
      ac: { sleep: 0, displaysleep: 10, powermode: 2 },
      battery: { displaysleep: 2, powermode: 0 },
    })

    await wallpaper(h, path.join(HOSTS, "macbook/files/wallpaper.jpg"))

    await sshKeys(h, { id_ed25519: "adam-macbook" })
    await gitConfig(h, REPO, { "remote.origin.url": "git@github.com:adamhl8/homelab.git" })

    const defaultsResult = await macosDefaults(h, MACOS_DEFAULTS)

    // Leave out folders, because macOS lets only Finder handle them.
    // `NSFileViewer` in `MACOS_DEFAULTS` sends Reveal in Finder to ForkLift instead.
    const handlersResult = await fileHandlers(h, await readFileHandlers(h), { needs: [brewResult] })

    // Leave AltTab and Shottr running because `killall` doesn't relaunch them, and they read defaults on launch.
    await h.run("Restart Dock, Finder, and Control Center", {
      after: [defaultsResult, handlersResult],
      command: async ({ inspect }) => {
        // Use `inspect` because `killall` exits 1 for an app that isn't running.
        for (const app of ["Dock", "Finder", "ControlCenter"]) await inspect(`killall ${app}`)
      },
    })

    await removeStaleLoginItems(h)

    await h.dir("~/.aws", { mode: PRIVATE_DIRECTORY_MODE })

    await linkFiles(h, { ...DOTFILES, ...(await binScripts()) })

    await fish(h)
  },
)
