import type { Host, Platform } from "tsinfra"

// Read the login shell from the user database, which is Directory Services on macOS and `passwd` on Linux.
const LOGIN_SHELL_COMMANDS: Record<Platform, string> = {
  darwin: "dscl . -read /Users/$USER UserShell | cut -d' ' -f2",
  linux: "getent passwd $USER | cut -d: -f7",
}

const FISHER_URL = "https://raw.githubusercontent.com/jorgebucaran/fisher/main/functions/fisher.fish"

/**
 * Makes fish the login shell, and keeps the fisher plugins in `plugins` installed and updated. The host's
 * `~/.config/fish/fish_plugins` has to list the same plugins before this runs, because `fisher update` reads it.
 */
export const fish = async (h: Host, plugins: string[]) => {
  const { platform } = h.facts
  const fishPath = await h.read("command -v fish")
  const shellenv = await h.read("brew shellenv fish")

  // Add the newline back because `read` trims it.
  await h.file("~/.config/fish/conf.d/homebrew.fish", `${shellenv}\n`)

  // Allow fish in `/etc/shells` because `chsh` only accepts a shell listed there.
  await h.ensure("Allow fish as a login shell", {
    want: true,
    check: `grep -qx ${fishPath} /etc/shells`,
    fix: `echo ${fishPath} | sudo tee -a /etc/shells`,
  })

  await h.ensure("Fish is the login shell", {
    want: fishPath,
    check: LOGIN_SHELL_COMMANDS[platform],
    fix: `sudo chsh -s ${fishPath} $USER`,
  })

  // Use `fisher update` because it installs missing plugins and removes unlisted ones.
  await h.ensure("Sync fisher plugins", {
    want: new Set(plugins),
    check: "fish -c 'fisher list'",
    fix: `fish -c "curl -sL ${FISHER_URL} | source && fisher update"`,
  })

  await h.run("Update fisher plugins", { after: "always", command: "fish -c 'fisher update'" })
}
