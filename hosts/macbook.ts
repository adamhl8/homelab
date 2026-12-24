import path from "node:path"
import process from "node:process"

import { host, PRIVATE_DIRECTORY_MODE, PRIVATE_FILE_MODE } from "tsinfra"
import { brewPackages } from "tsinfra/integrations/brew"
import { bunGlobals } from "tsinfra/integrations/bun"
import { hostname } from "tsinfra/integrations/hostname"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"
import { dockApps } from "tsinfra/integrations/macos/dock"
import { fileHandlers } from "tsinfra/integrations/macos/file-handlers"
import { powerSettings } from "tsinfra/integrations/macos/power"
import { wallpaper } from "tsinfra/integrations/macos/wallpaper"
import { printers } from "tsinfra/integrations/printers"

import { binScripts, linkFiles } from "#hosts/integrations/files.ts"
import { fish } from "#hosts/integrations/fish.ts"
import { iosevkaFonts } from "#hosts/integrations/fonts.ts"
import { gitClones } from "#hosts/integrations/git-clones.ts"
import { gitConfig } from "#hosts/integrations/git.ts"
import { iinaPlugins } from "#hosts/integrations/macos/iina-plugins.ts"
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
import { PRINTERS } from "#hosts/macbook/printers.ts"

// Set `PATH` for the programs this script runs itself, like `sops`. The host's `path` below covers only its steps.
// A fresh Mac's shell doesn't have Homebrew on `PATH` yet.
process.env["PATH"] = `/opt/homebrew/bin:${process.env["PATH"] ?? ""}`

// Matches the lines of `pi update --extensions` for a package that moved, like `  npm:pi-lens 4.7.0 -> 4.8.0`, and its
// warning for one that should have, like `npm:pi-lens is still 4.7.0 (registry reports 4.8.0)`.
const PI_UPDATE_LINE = /^ {2}\S.* -> | is still /v

export default host(
  {
    name: "macbook",
    target: "@local",
    sudo: { password: await secret("homelab_password") },
    // Keep Homebrew last because `brew shellenv` prints nothing when its folders already come first in `PATH`.
    path: ["~/.bun/bin", "~/.local/share/fnm/aliases/default/bin", "/opt/homebrew/bin"],
  },
  async (h) => {
    await hostname(h, "adam-macbook", { displayName: "Adam’s MacBook Pro" })

    // Install brew packages first because later steps use what they install, like `fnm`, `fish`, and the apps.
    const brewResult = await brewPackages(h, BREW_PACKAGES, { upgrade: true, greedy: true, force: true })

    const bunResult = await bunGlobals(h, [
      "@adamhl8/bask",
      "tsinfra",
      "@adamhl8/declutter",
      "@adamhl8/getbook",
      "delete-refs",
      "pnpm@11",
      "turbo",
      "@earendil-works/pi-coding-agent",
      "skills",
      "agent-browser",
    ])

    // Install Node before the steps that run `skills` and `pi`, because both are Node programs.
    await nodeVersions(h, ["latest", "22"], { default: "latest", needs: [brewResult] })

    await piSkills(
      h,
      {
        "agent-browser": "vercel-labs/agent-browser",
        arktype: "arktypeio/arktype",
        daisyui: "saadeghi/daisyui",
        "frontend-design": "anthropics/skills",
        "gh-stack": "github/gh-stack",
        "openscreen-demo": "getopenscreen/openscreen",
      },
      { needs: [bunResult] },
    )

    await iosevkaFonts(h, { githubToken: await secret("gh_token") })

    await installTinkerTool(h)
    await installArchon(h)

    // Turn on a plugin added here in `MACOS_DEFAULTS` too.
    await iinaPlugins(h, ["adamhl8/iina-video-cleaner"])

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

    // Check for the queue first, because the printer only has to be on when `printers` adds it.
    await h.manual("Turn on the printer", {
      want: true,
      check: 'lpstat -v Canon_TS6400_series || ippfind -T 3 "Canon TS6400 series._ipps._tcp.local."',
      prompt: "Turn on the Canon printer, so it can be found on the network and added.",
      autoVerify: true,
    })
    await printers(h, PRINTERS, { default: "Canon_TS6400_series" })

    await sshKeys(h, { id_ed25519: "adam-macbook" })
    await gitConfig(h, REPO, { "remote.origin.url": "git@github.com:adamhl8/homelab.git" })
    await gitClones(
      h,
      {
        "adamhl8/*": "~/dev/*",
        "adamhl8/homelab": "~/homelab",
        "adamhl8/obsidian": "~/obsidian",
        "Parlay-Finance/prevet": "~/parlay/prevet",
      },
      { exclude: ["adamhl8/share"], githubToken: await secret("gh_token") },
    )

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

    await h.dir("~/.config/getbook", { mode: PRIVATE_DIRECTORY_MODE })
    // Keep an existing registration, because the books claimed with it are tied to it.
    await h.file("~/.config/getbook/registration.json", await secret("getbook_registration"), {
      secret: true,
      mode: PRIVATE_FILE_MODE,
      overwrite: false,
    })

    await linkFiles(h, { ...DOTFILES, ...(await binScripts()) })

    // Write the file instead of linking it, because OrbStack replaces a link with a regular file when it saves.
    // `orb config` could set this too, but it starts OrbStack's VM even to read a setting.
    await h.file("~/.orbstack/vmconfig.json", JSON.stringify({ mount_hide_shared: true }, undefined, "\t"), {
      mode: PRIVATE_FILE_MODE,
    })

    // Write the file instead of linking it, because CC Safety Net refuses to read a linked one.
    // It checks only Pi's own shell tools by default, so list the ones our Pi packages add.
    await h.file(
      "~/.cc-safety-net/rules/rule.json",
      `${JSON.stringify({ version: 1, rules: [], command_tools: ["bg_run"] }, undefined, 2)}\n`,
    )

    await h.run("Update Pi packages", {
      after: "always",
      command: async ({ exec }) => {
        const output = await exec("pi update --extensions")
        const updateLines = output.split("\n").filter((line) => PI_UPDATE_LINE.test(line))
        return updateLines.map((line) => line.trim()).join("\n")
      },
    })

    // Download agent-browser its own Chrome, because otherwise it runs the everyday one, which then won't open a window.
    // Remove every version except the newest, because it never deletes old ones.
    await h.run("Update agent-browser's Chrome", {
      after: "always",
      command: async ({ exec }) => {
        await exec("agent-browser install")
        const newestFirst = await exec("ls -t ~/.agent-browser/browsers")
        const versions = newestFirst.split("\n").filter((name) => name.startsWith("chrome-"))
        const [newest, ...oldVersions] = versions
        for (const version of oldVersions) await exec(`rm -rf ~/.agent-browser/browsers/"${version}"`)
        const [previous] = oldVersions
        return previous === undefined ? undefined : `${previous} -> ${newest}`
      },
    })

    await fish(h)
  },
)
