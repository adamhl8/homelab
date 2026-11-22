import type { EnvOptions, Host } from "tsinfra"
import { PUBLIC_EXECUTABLE_MODE } from "tsinfra"

/** What a brew command needs so brew's own `sudo` calls get the password. */
export type BrewSudo = EnvOptions

const ASKPASS_PATH = "~/.local/share/brew/askpass"
// Name the variable `HOMEBREW_*` because `bin/brew` drops every other variable.
// Keep "PASSWORD" in it so brew hides it from cask and formula code while loading them.
const ASKPASS_HELPER = `#!/bin/sh\nprintf '%s\\n' "$HOMEBREW_SUDO_PASSWORD"\n`

/** Writes the askpass helper when there's a password, and returns what a brew command needs to use it. */
export const setUpBrewSudo = async (h: Host, sudoPassword: string | undefined): Promise<BrewSudo> => {
  if (sudoPassword === undefined) return {}
  // Point brew's own `sudo` calls at the helper, because tsinfra's `sudo` function doesn't reach them.
  await h.file(ASKPASS_PATH, ASKPASS_HELPER, { mode: PUBLIC_EXECUTABLE_MODE })
  // Let the shell expand `~`, because sudo takes `SUDO_ASKPASS` literally.
  const askpassPath = await h.read(`echo ${ASKPASS_PATH}`)
  // Set `DISPLAY` because `mas` runs `sudo` without `-A`.
  // With no terminal, `sudo` uses `SUDO_ASKPASS` only when `DISPLAY` is set, to any value.
  return {
    env: { SUDO_ASKPASS: askpassPath, DISPLAY: "none" },
    secretEnv: { HOMEBREW_SUDO_PASSWORD: sudoPassword },
  }
}
