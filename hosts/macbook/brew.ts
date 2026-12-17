import type { BrewPackages } from "tsinfra/integrations/brew"

export const BREW_PACKAGES = {
  taps: ["mikescher/tap", "adamhl8/inspectarr", "localstack/tap", "openai/tools"],
  brews: [
    "git",

    "fish",
    "starship",
    "micro",

    "bat",
    "eza",
    "fd",
    "fzf",
    "ripgrep",
    "jq",
    "yq",

    "age",
    "sops",

    "doggo",
    "iperf3",

    "bun",
    "fnm",
    "uv",

    "awscli",
    "opentofu",
    "caddy",
    "mikescher/tap/dops",

    "gh",
    "git-cliff",
    "lefthook",
    "actionlint",
    "shellcheck",
    "shfmt",
    "dockerfmt",

    "bash",
    "coreutils",
    "diffutils",
    "findutils",
    "curl",
    "wget",
    "gawk",
    "gnu-sed",
    "gnu-tar",
    "grep",
    "gzip",
    "zip",
    "unzip",

    "localstack/tap/localstack-cli",
    "openai/tools/tart",
    "gptfdisk",

    "ffmpeg",
    "adamhl8/inspectarr/inspectarr",

    "m-cli",
    "mas",

    "openjdk@17",
    "qpdf",
  ],
  casks: [
    "android-commandlinetools",
    "android-platform-tools",

    "font-atkinson-hyperlegible-next",

    "ghostty",
    "zed",
    "claude-code@latest",
    "claude",
    "orbstack",

    "zen",
    "google-chrome",
    "netdownloadhelpercoapp",

    "obsidian",

    "1password",
    "protonvpn",
    "tailscale-app",

    "discord",
    "signal",
    "slack",

    "iina",
    "jellyfin-media-player",
    "losslesscut",
    "quicklook-video",
    "calibre",
    "adobe-digital-editions",

    "forklift",
    "keka",
    "raycast",
    "alt-tab",
    "linearmouse",
    "shottr",
    "openscreen",
    "music-decoy",
    "cameracontroller",
    "qdirstat",

    "adobe-acrobat-pro",
    "bambu-studio",
    "steam",
    "battle-net",

    "anydesk",
    "parsec",
    "drata-agent",
  ],
  mas: {
    AudioWrangler: "1565701763",
    "Brother iPrint&Scan": "1193539993",
    "Color Picker": "1545870783",
    KeepTop: "6739556266",
    "Menu Bar Calendar": "1558360383",
    "Pure Paste": "1611378436",
    "Signal Shifter": "6446061552",
  },
  uv: ["cyberdrop-dl-patched"],
} satisfies BrewPackages
