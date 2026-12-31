import process from "node:process"

import { host } from "tsinfra"
import { brewPackages } from "tsinfra/integrations/brew"
import { bunGlobals } from "tsinfra/integrations/bun"

import { secret } from "#hosts/lib/sops.ts"
import { setupAgentBrowser } from "#hosts/macbook/agent-browser.ts"
import { setup1Password } from "#hosts/macbook/apps/1password.ts"
import { setupAdobeAcrobat } from "#hosts/macbook/apps/adobe-acrobat.ts"
import { setupAltTab } from "#hosts/macbook/apps/alt-tab.ts"
import { setupArchon } from "#hosts/macbook/apps/archon.ts"
import { setupAudioWrangler } from "#hosts/macbook/apps/audio-wrangler.ts"
import { setupCameraController } from "#hosts/macbook/apps/camera-controller.ts"
import { setupForkLift } from "#hosts/macbook/apps/forklift.ts"
import { setupGhostty } from "#hosts/macbook/apps/ghostty.ts"
import { setupIina } from "#hosts/macbook/apps/iina.ts"
import { setupKeka } from "#hosts/macbook/apps/keka.ts"
import { setupLinearMouse } from "#hosts/macbook/apps/linearmouse.ts"
import { setupMenuBarCalendar } from "#hosts/macbook/apps/menu-bar-calendar.ts"
import { setupOrbStack } from "#hosts/macbook/apps/orbstack.ts"
import { setupProtonVpn } from "#hosts/macbook/apps/protonvpn.ts"
import { setupPurePaste } from "#hosts/macbook/apps/pure-paste.ts"
import { setupRaycast } from "#hosts/macbook/apps/raycast.ts"
import { setupShottr } from "#hosts/macbook/apps/shottr.ts"
import { setupTailscale } from "#hosts/macbook/apps/tailscale.ts"
import { setupTinkerTool } from "#hosts/macbook/apps/tinkertool.ts"
import { setupZed } from "#hosts/macbook/apps/zed.ts"
import { setupAws } from "#hosts/macbook/aws.ts"
import { setupBin } from "#hosts/macbook/bin.ts"
import { BREW_PACKAGES } from "#hosts/macbook/brew.ts"
import { BUN_GLOBALS } from "#hosts/macbook/bun.ts"
import { setupCyberdropDl } from "#hosts/macbook/cyberdrop-dl.ts"
import { setupFish } from "#hosts/macbook/fish.ts"
import { setupFonts } from "#hosts/macbook/fonts.ts"
import { setupGetbook } from "#hosts/macbook/getbook.ts"
import { setupGit } from "#hosts/macbook/git.ts"
import { setupMacos } from "#hosts/macbook/macos.ts"
import { setupMicro } from "#hosts/macbook/micro.ts"
import { setupNode } from "#hosts/macbook/node.ts"
import { setupPi } from "#hosts/macbook/pi.ts"
import { setupSsh } from "#hosts/macbook/ssh.ts"

// Set `PATH` for the programs this script runs itself, like `sops`. The host's `path` below covers only its steps.
// A fresh Mac's shell doesn't have Homebrew on `PATH` yet.
process.env["PATH"] = `/opt/homebrew/bin:${process.env["PATH"] ?? ""}`

export default host(
  {
    name: "macbook",
    target: "@local",
    sudo: { password: await secret("homelab_password") },
    // Keep Homebrew last because `brew shellenv` prints nothing when its folders already come first in `PATH`.
    path: ["~/.bun/bin", "~/.local/share/fnm/aliases/default/bin", "/opt/homebrew/bin"],
  },
  async (h) => {
    // Install packages first because later steps use what they install, like `fnm`, `fish`, and the apps.
    const brewResult = await brewPackages(h, BREW_PACKAGES, { upgrade: true, greedy: true, force: true })

    await setupMacos(h, { needs: [brewResult] })
    // Write the SSH keys before setting up git, because it clones my repos over SSH.
    await setupSsh(h)
    await setupGit(h)
    // Set up Node before Pi, because `skills` and `pi` are Node programs.
    await setupNode(h, { needs: [brewResult] })
    await setupFish(h)
    await setupMicro(h)
    await setupBin(h)
    await setupFonts(h)

    const bunResult = await bunGlobals(h, BUN_GLOBALS)
    await setupAws(h)
    await setupPi(h, { needs: [bunResult] })
    await setupAgentBrowser(h)
    await setupGetbook(h)
    await setupCyberdropDl(h)

    await setupGhostty(h)
    await setupZed(h, { needs: [brewResult] })
    await setupOrbStack(h)

    await setup1Password(h)
    await setupTailscale(h)
    await setupProtonVpn(h)
    await setupForkLift(h)
    await setupKeka(h, { needs: [brewResult] })
    await setupIina(h, { needs: [brewResult] })
    await setupRaycast(h)
    await setupAltTab(h)
    await setupShottr(h)
    await setupAdobeAcrobat(h, { needs: [brewResult] })
    await setupArchon(h)

    await setupTinkerTool(h)
    await setupLinearMouse(h)
    await setupPurePaste(h)
    await setupMenuBarCalendar(h)
    await setupAudioWrangler(h)
    await setupCameraController(h)
  },
)
