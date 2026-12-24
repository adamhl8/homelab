import { PRIVATE_FILE_MODE } from "tsinfra"

import type { LinkSource } from "#hosts/integrations/files.ts"

/**
 * Each path on the macbook, mapped to its source under `hosts/`. Sources without a mode get 644, or 755 for a
 * directory.
 */
export const DOTFILES = {
  "~/.gitconfig": "files/.gitconfig",
  "~/.prettierrc.mjs": "files/.prettierrc.mjs",
  "~/.config/micro/bindings.json": "files/micro_bindings.json",
  "~/.config/starship.toml": "files/starship.toml",
  "~/.config/fish/config.fish": "files/config.fish",
  "~/.config/fish/fish_plugins": "files/fish_plugins",
  "~/.config/zed/settings.json": { source: "files/zed/settings.json", mode: PRIVATE_FILE_MODE },
  "~/.config/zed/keymap.json": "files/zed/keymap.json",
  "~/.config/zed/tasks.json": "files/zed/tasks.json",
  "~/.config/zed/snippets/typescript.json": "files/zed/snippets/typescript.json",
  "~/.config/ghostty/config": "macbook/files/ghostty",
  "~/Library/KeyBindings/DefaultKeyBinding.dict": "macbook/files/DefaultKeyBinding.dict",
  "~/Library/Application Support/linearmouse/linearmouse.json": "macbook/files/linearmouse.json",
  "~/.config/git/ignore": "macbook/files/git-ignore",
  "~/.config/codebook/codebook.toml": "macbook/files/codebook.toml",
  "~/.config/cyberdrop-dl/config.yaml": "macbook/files/cyberdrop-dl.yaml",
  // Use owner-only like gh, which writes its config files 600 because the same directory can hold tokens.
  "~/.config/gh/config.yml": { source: "macbook/files/gh-config.yml", mode: PRIVATE_FILE_MODE },
  "~/.claude/settings.json": "macbook/files/claude/settings.json",
  "~/.claude/CLAUDE.md": "macbook/files/claude/CLAUDE.md",
  "~/.claude/commands/organize-stars.md": "macbook/files/claude/commands/organize-stars.md",
  "~/.pi/agent/settings.json": "macbook/files/pi/settings.json",
  "~/.pi/agent/AGENTS.md": "macbook/files/pi/AGENTS.md",
  "~/.pi/agent/keybindings.json": "macbook/files/pi/keybindings.json",
  "~/.pi/agent/mcp.json": "macbook/files/pi/mcp.json",
  "~/.pi/agent/extensions/dictation.ts": "macbook/files/pi/extensions/dictation.ts",
  "~/.pi/agent/extensions/footer.ts": "macbook/files/pi/extensions/footer.ts",
  "~/.pi/agent/extensions/notify.ts": "macbook/files/pi/extensions/notify.ts",
  "~/.pi/agent/extensions/recap-card.ts": "macbook/files/pi/extensions/recap-card.ts",
  "~/.pi/agent/extensions/subagent/config.json": "macbook/files/pi/subagents.json",
  "~/.pi-lens/config.json": "macbook/files/pi/pi-lens.json",
  // Use owner-only because Pi Voice writes it 600.
  "~/.pi/agent/pi-voice.json": { source: "macbook/files/pi/pi-voice.json", mode: PRIVATE_FILE_MODE },
  "~/.pi/agent/pi-vcc-config.json": "macbook/files/pi/pi-vcc-config.json",
  "~/.pi/agent/web-search.json": "macbook/files/pi/web-search.json",
  "~/.pi/agent/configs/recap.json": "macbook/files/pi/recap.json",
  "~/.pi/agent/configs/session-name.json": "macbook/files/pi/session-name.json",
  "~/.pi/agent/skills": "macbook/files/pi/skills",
  "~/.pi/agent/prompts": "macbook/files/pi/prompts",
  // Use owner-only because `ssh_config(5)` asks for it, and the file maps out hosts, users, and keys.
  "~/.ssh/config": { source: "files/ssh_config", mode: PRIVATE_FILE_MODE },
  "~/.ssh/allowed_signers": "files/allowed_signers",
  // Use owner-only for both because `aws configure` creates them 600.
  "~/.aws/config": { source: "files/aws_config", mode: PRIVATE_FILE_MODE },
  "~/.aws/credentials": { source: "files/aws_credentials", mode: PRIVATE_FILE_MODE },
} satisfies Record<string, LinkSource>
