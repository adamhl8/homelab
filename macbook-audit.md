# MacBook audit (layer -1)

What's on this Mac that `hosts/macbook.ts` doesn't capture, as of 2026-11-19. The goal: wipe the
Mac, run bootstrap and `tsinfra apply macbook`, and get it back the way you want it.

How it was built: a read-only collector ran on this Mac and in a clean macOS 26 Tart VM. The VM
diff removed factory defaults. Then everything `macbook.ts`, `brew.ts`, `dotfiles.ts`, and
`macos-defaults.ts` already manage was struck out. What's left was filtered by one question: would
you notice it missing after a rebuild? The VM is a macOS version behind this Mac, so a few Apple
keys below are marked "confirm" because they may just be macOS 27 writing a default.

Items are grouped by the kind of work. "Confirm" means I think it's yours, but check it first.

## Before you wipe anything (data, not config)

The VM test proves config comes back. It says nothing about data, and this Mac has no Time Machine
destination, and Desktop/Documents are not in iCloud.

- [ ] `~/dev/rarebound` has 20 uncommitted files and its branch has no upstream.
- [ ] `~/dev/tsinfra` has 1 unpushed commit. `~/dev/bask` has 1 uncommitted file.
- [ ] Data outside git and iCloud: `~/Documents`, `~/Desktop`, `~/Downloads`, `~/Calibre Library`,
      `~/tools` (SimpDL, the `ofscraper` binary, URL lists), `~/.hermes`. Back these up somewhere,
      or decide they're disposable.

## 1. New integrations (or extensions of existing ones)

- [x] **Extend `macosDefaults` to cover what it can't write today.** It handles scalar values in
      the normal domain only. Several items below need more:
  - `-currentHost` domains (modifier remap, screensaver idle time, tap to click)
  - dict and array values (symbolic hotkeys, Color Picker formats, IINA plugin order)
  - data blobs (AltTab's hold shortcut is an archived `NSData`)
  - keys with spaces need quoting in the `defaults write` command

- [ ] **Login items** (System Settings, General, Login Items, "Open at Login"). Nothing manages
      this list today. Want these 6:

      Raycast, Shottr, OrbStack, Pure Paste, Menu Bar Calendar, Signal Shifter

      System Events can read and write the list:
      `osascript -e 'tell application "System Events" to get the name of every login item'` to
      check, and `make login item at end with properties {path:"/Applications/X.app", hidden:false}`
      to add. On a fresh Mac, the first run asks permission for the terminal to control System
      Events. That's one click, and it belongs in section 5.
      Leave out Drata Agent and Acrobat Collaboration Synchronizer, which their installers add.
      The list also has six apps you no longer have (section 6).

- [x] **System keyboard shortcuts** (`com.apple.symbolichotkeys`, `AppleSymbolicHotKeys`). These
      are the ones you changed. Copy each entry's exact value from
      `defaults read com.apple.symbolichotkeys`, then run
      `/System/Library/PrivateFrameworks/SystemAdministration.framework/Resources/activateSettings -u`
      so they apply without a logout.
  - [x] 64 and 65 disabled: Spotlight (Cmd-Space) and Finder search (Cmd-Opt-Space). Raycast's
        hotkey is Cmd-Space, so this one matters. The defaults integration runs `activateSettings -u`
        after a hotkey change.
  - [x] 28 to 31 disabled: the Cmd-Shift-3/4 screenshot shortcuts, for Shottr.
  - [x] 27 disabled: move focus to next window (Cmd-`), which AltTab uses.
  - [x] 263 enabled on Ctrl-Opt-Cmd-`: "Ask Siri about active window". Moved off its default,
        Cmd-Shift-Space, which 1Password's Quick Access uses.
  - [x] Left out: 61, select next input source (Ctrl-Opt-Space), which is macOS's default shortcut.
  - [x] 260 (Game Overlay, Cmd-Esc) and 164 disabled. 164 is probably Dictation, but Apple's table
        doesn't list it.
  - [x] Deferred: 176, with the rest of Siri (section 3).
  - Names and default shortcuts for most IDs:
    `/System/Library/ExtensionKit/Extensions/KeyboardSettings.appex/Contents/Resources/en.lproj/DefaultShortcutsTable.xml`

- [x] Left out: the Cmd and Option swap for the Logitech keyboard. Not used anymore.

- [ ] **Printer.** Canon TS6400 over AirPrint, so it's one `lpadmin` call:
      `lpadmin -p Canon_TS6400_series -E -v 'dnssd://Canon%20TS6400%20series._ipps._tcp.local./?uuid=00000000-0000-1000-8000-0018d310e9c4' -m everywhere`.

- [ ] **IINA plugins.** Four live in `~/Library/Application Support/com.colliderli.iina/plugins`:
      your `iina-video-cleaner` (from `~/dev/video-cleaner`) plus `ytdl`, `opensub`, and
      `user-script`. IINA comes with the last three. Yours is installed in IINA's settings from
      GitHub, as `adamhl8/iina-video-cleaner`. The
      `iina-plugin` CLI can only create, pack, and link plugins. The enable flags are defaults
      (section 3). `com.example.iina-plugin-template` is enabled but not installed, so leave it out.

- [ ] **Claude Code skills from the skills CLI.** `gh-stack` and `openscreen-demo` were installed by
      `npx skills` and are recorded in `~/.agents/.skill-lock.json` with their source repos.
      Either link the lock file and check whether the CLI can restore from it, or add them as
      install steps.

- [ ] **Git repos (your call).** 33 checkouts, all on GitHub. A "clone if missing" step would
      bring back the ones you want. Most live in `~/dev`:

      adamhl.dev, adamhl8, astro-validate-env, bask, configs, dataviewjs-habit-tracker,
      declutter, delete-refs, discord-app-bot, discord-bot-shared, discord-message-mirror-bot,
      filterql, font-iosevka, guild-sim, homebrew-inspectarr, inspectarr,
      jsonresume-theme-react-tailwind, obsidian-toggle-both-sidebars, oxlint-plugin-clean-modules,
      oxlint-plugin-package-boundaries, rarebound, release-it-git-cliff, school, scoop-inspectarr,
      ts-explicit-errors, tsinfra, venmo-actual (actual-budget-venmo-importer), video-cleaner
      (iina-video-cleaner)

      Elsewhere: `~/obsidian` (your vault, so this one probably matters most), `~/parlay/prevet`
      (Parlay-Finance), `~/tools/SimpDL` (third-party). `~/homelab` is cloned by bootstrap, and the
      daisyui checkout belongs to a Claude Code plugin marketplace.

## 2. Files to bring into the repo

- [ ] `~/.claude/commands/cleanup-comments.md`: link, like `organize-stars.md`.
- [ ] `~/.claude/skills/{pr-description,review-pr-findings,typescript}/SKILL.md`: your own skills,
      not in the repo. Link.
- [ ] `~/bin/dev-cleanup.sh`: a 72 KB script of yours, not in the repo. Move it to
      `hosts/files/bin/` so `binScripts` links it.
- [ ] `~/.config/cyberdrop-dl/config.yaml`: link. Its `api_key`, `password`, and `cookies` fields
      are empty today. If you ever fill them, that file needs sops.
- [ ] **Zed extensions.** 33 are installed and nothing declares them. Zed has a built-in for this:
      add `auto_install_extensions` to `hosts/files/zed/settings.json`. The installed set:
      astro, biome, caddyfile, catppuccin, catppuccin-icons, codebook, docker-compose, dockerfile,
      fish, git-firefly, gleam, golangci-lint, gosum, graphql, groovy, html, java, just, lua,
      material-icon-theme, opentofu, oxc, prisma, proto, ruby, sql, swift, toml, tsgo, typst,
      vscode-dark-modern, xml, zig. Prune before adding.
- [ ] `~/.orbstack/vmconfig.json` (`data_allow_backup`, `mount_hide_shared`): copy, not link,
      because OrbStack rewrites it.
- [ ] **Raycast.** Its hotkeys, extensions, quicklinks, and snippets live in an encrypted database,
      not defaults, and Cloud Sync is off (no Pro). Export a `.rayconfig` (Settings, Advanced,
      Export) into the repo, and keep its export password in sops. Importing it is a manual
      double-click.
- [ ] `~/.npmrc`: holds an npm `_authToken`. Already in `todo.md`: template it from sops.
- [ ] Links apps normally create through their settings: `~/bin/iina-plugin` (to IINA's binary)
      and `/usr/local/bin/tailscale` (Tailscale's "Install CLI", needs sudo).

## 3. Settings to add to `macos-defaults.ts`

Values are what this Mac has now. Anything that needs section 1's extension is marked.

**macOS**

- [x] `com.apple.AppleMultitouchTrackpad` `ActuateDetents: 0` (the other half of "Force Click and
      haptic feedback" off, with `ForceSuppressed`)
- [x] Left out: `-currentHost` `NSGlobalDomain` `com.apple.mouse.tapBehavior: 1`. `Clicking` is the
      tap to click setting. This one is a user default, which the login window can't read before
      login, and nothing shows it's needed. If tap to click is off after a reinstall, add it.
- [x] `-currentHost` `com.apple.screensaver` `idleTime: 0` (Lock Screen, "Start Screen Saver when
      inactive": Never)
- [x] `NSGlobalDomain` `AppleIconAppearanceTheme: "RegularLight"` (Icon & widget style, light
      variant). The other two keys aren't settings: `NSAutoFillHeuristicControllerEnabled` is dead
      on macOS 27 (section 6), and `shouldShowRSVPDataDetectors` is a cache iCloud's
      `CloudSubscriptionFeatures` daemon writes.
- [ ] Deferred to the next macOS reinstall: Siri. Want "Listen for" and the keyboard shortcut off.
      `Assistant Enabled` isn't managed. Until then, set both by hand. Run `bask defaults-diff`
      while toggling each one, then test that writing the keys works.
  - "Listen for": `com.apple.Siri` `VoiceTriggerUserEnabled` or `com.apple.voicetrigger`
    `VoiceTrigger Enabled`. CIS's macOS 26 benchmark says only the GUI can turn it off.
  - Shortcut: `com.apple.Siri` `KeyboardShortcutSAE`, `KeyboardShortcutPreSAE`, or symbolic hotkey
    176, which has the same shape as `KeyboardShortcutSAE`.

**Already-managed apps, keys not yet in the file**

- [x] Shottr: redone from a fresh launch (1.10.0). Four hotkeys, `afterGrab*`, `defaultFolder`,
      `showIntro`, and `showMenubarIcon`. The other keys in the file are gone.
- [x] Ice: removed, because it's no longer maintained. Its menu bar spacing is now set directly, with
      `NSStatusItemSpacing` and `NSStatusItemSelectionPadding` under `currentHost`.
- [x] AltTab: redone from a fresh launch (11.10.2). Added `appearanceStyle` and `showTitles`, updated
      the archived shortcut, and dropped `updatePolicy`, which is back at its default.

**Other apps**

- [x] ForkLift: redone from a fresh launch (4.7.8). Added the toolbar items, `cloudSync`,
      `listViewNameColumnSizing`, and `setupDone`, which skips the setup screen.
- [x] Left out: ForkLift's `theme`, which is its default, and `viewSettings`, one archive that also has
      the sort order and column widths. ForkLift rewrites it with its keys in a different order.
- [x] IINA: redone from a fresh launch (1.5.1). Twelve keys, and `hardwareDecoder` and
      `enableAdvancedSettings` are gone.
- [ ] IINA: the four `PluginEnabled.<id>: true` keys and `PluginOrder`. Do these with the plugins
      (section 1).
- [x] Pure Paste: redone from a fresh launch (1.14.6), with the same four settings as before.
- [x] Menu Bar Calendar: `menuBarIcon: "date"`, `useGoogleCalendar: true`. Checked against a fresh
      launch. Left out `calendarDayClickAction`, `dimWeekend`, and `showWeekNumbers`, which weren't
      changed from its defaults.
- [x] Left out: Onigiri, which you've removed since the audit.
- [x] AudioWrangler: `showMenuBarIcon: false`, `prependNewDevices: false`. Checked against a fresh launch. Left out the
      `inputDevices` and `outputDevices` lists, which change with every new device and can hold hardware
      addresses. Order the devices by hand.
- [x] Left out: Color Picker. Its settings were reset to check them, and nothing needed changing.
- [x] Tailscale: `HideDockIcon: true`, `TailscaleStartOnLogin: true`
- [x] ProtonVPN: `Firewall: true` (kill switch) and `NetShieldadamhl: 0` (off). Left out `alternativeRouting` and `StartOnBoot`, which are
      defaults (6.5.2), `ConnectOnDemand`, which only records that it has connected, and
      `smartProtocol`, which needs the system extension approved first.
- [x] Left out: UTM, which you've removed since the audit.
- [x] Left out: Keka. A fresh launch writes the same settings, so none of them were changed.
- [x] File handlers: IINA and Keka open what their own plists say, set by `fileHandlers`. This audit missed
      IINA's.

## 4. Packages

- [x] Apps installed outside brew:
  - Claude: added (cask `claude`).
  - Openscreen, Adobe Digital Editions, Video DownloadHelper CoApp: added (casks `openscreen`,
    `adobe-digital-editions`, `netdownloadhelpercoapp`). The `openscreen` cask already follows the
    maintained `getopenscreen/openscreen` fork. `Adobe Digital Editions.app` is the installer's own
    symlink to the 4.5 app, not a second copy.
  - TinkerTool: `installTinkerTool` in `hosts/macbook/apps/tinkertool.ts` keeps it on the
    version its product page lists, and fills in the download page's form, because there's no cask.
  - Archon: `installArchon` installs it from its latest GitHub release, and it updates itself.
  - vibe: removed, with its 1.6 GB of models.
- [x] **Claude Code CLI.** Uses the `claude-code@latest` cask, with
      `CLAUDE_CODE_PACKAGE_MANAGER_AUTO_UPDATE` in its settings so it updates itself. After the next
      apply, remove the native install: `~/.local/bin/claude` and `~/.local/share/claude`.
- [x] **Node.** `nodeVersions` installs the newest `latest` and `22` with `fnm`, makes `latest` the
      default, and removes every other version. `system-update.ts` no longer touches Node.
- [x] **Rust.** Dropped, because it isn't used. The toolchain came from rustup's own installer, so
      `rustup self uninstall` removes `~/.rustup` and `~/.cargo`. The `~/.cargo/bin` path is gone too.
      Starship keeps its `$rust` module, which shows nothing without `rustc`.
- [x] Hermes agent: dropped, because it isn't used. `~/.hermes` was already gone, and its three wrappers
      in `~/.local/bin` are removed.

## 5. Can't be automated (README: "what layer -1 doesn't cover")

- **Sign-ins:** App Store, 1Password, Raycast, Zen (Firefox Sync, if you use it), Discord, Slack,
  Signal, Steam, Battle.net, Tailscale, ProtonVPN, Claude, `gh auth login`, `aws sso login`, and
  `docker login` for ghcr.io, Docker Hub, and registry.vulcan.mil (Docker keeps these in the
  keychain).
- **Licenses:** ForkLift and Shottr store theirs in defaults (`registrationData`, `kc-license`).
  AltTab Pro is in its keychain, and the titles style and second shortcut need it.
  Keep the keys in 1Password and enter them by hand.
- **Privacy permissions:** Accessibility, Screen Recording, and Full Disk Access for AltTab,
  LinearMouse, Raycast, Shottr, Ghostty, and others. macOS only allows granting these by hand or
  through MDM.
- **Wi-Fi configuration profile** (`wifi.cloudpath.net`): installed through that network's own
  onboarding.
- **Shottr's save folder:** choose Documents again in its settings. Shottr is sandboxed and also
  stores a bookmark to the folder. `defaultFolder` alone might not be enough (untested).
- **ForkLift's default view options:** text size 14, show hidden files, always calculate sizes.
- **ForkLift's favorites:** both are in the Favorites group, with Local Path, Base URL, and Note empty.

  | Field       | NAS                                                               | NAS (smb)     |
  | ----------- | ----------------------------------------------------------------- | ------------- |
  | Protocol    | Local                                                             | SMB           |
  | Server      |                                                                   | `incus.lan`   |
  | Port        |                                                                   | 445           |
  | Username    |                                                                   | `adam`        |
  | Password    |                                                                   | Enter by hand |
  | Path        | `/Volumes/100.100.100.100/adamhl8.github/incus-tailscale/storage` | `/storage`    |
  | Color Label | Blue                                                              | Orange        |

  NAS is a folder on the Tailscale share, so mount `http://100.100.100.100:8080/` before adding it.

- **Raycast import:** double-click the `.rayconfig` from section 2.
- **Drata agent:** enrollment.
- **"Launch at login" toggles inside 1Password and AudioWrangler.** They register themselves with
  macOS when you flip the switch in the app, and they keep nothing in defaults to write.
  (AltTab and Tailscale also register themselves, but their defaults keys in section 3 cover them.)
- **Automation permission** for the terminal to control System Events, the first time the
  login items step runs.
- **Per-app notification settings:** stored in `com.apple.ncprefs` as opaque flags.

## 6. Junk to clean up (optional, a wipe removes it anyway)

- Leftover prefs and Application Support folders from about 60 apps you no longer have (Amazon
  Prime Video, Moonlight, Moom, Loop, Zoom, Microsoft Remote Desktop, Telegram, VLC, JetBrains,
  Cursor, Arc, Brave, Opera, Vivaldi, Edge, Firefox, Plex, qBittorrent, balenaEtcher, CCleaner,
  and more).
- `/Library/LaunchDaemons/com.launch.vlabelprinter.plist`: from a label printer app (Labelife)
  that's gone. 2023. It's still enabled and runs `launch-vlabelprinter-task.sh` as root.
- Login items for apps you no longer have: Loop, Blip, LocalSend, BentoBox, boringBar, Onigiri.
- `/Applications/Banking.app`: an empty bundle with no `Contents`.
- The duplicate Adobe Digital Editions 4.5.
- `~/bin/incus-update`: a dangling link to `~/homelab/tools/incus-update`, which moved to
  `archive/`.
- Fish: the `sponge_*` universal variables (sponge isn't in `fish_plugins`), five stale
  `fishd.tmp.*` files, and `fish_user_paths` (`config.fish` already adds `~/.local/bin`).
- `~/.config/zed/settings_backup.json`.
- `NSAutoFillHeuristicControllerEnabled` in `NSGlobalDomain`: a global copy of the macOS 26.0
  AutoFill lag workaround. macOS 27's AppKit doesn't read it (it reads `NSAutoFillHeuristicsEnabled`).
  `defaults delete -g NSAutoFillHeuristicControllerEnabled`.
- `PluginEnabled.com.example.iina-plugin-template` in `com.colliderli.iina`: the plugin isn't
  installed. `defaults delete com.colliderli.iina PluginEnabled.com.example.iina-plugin-template`.

## 7. Looked at and skipped

- Brew formulae and casks: already in sync (`bask plan macbook` shows no cleanup candidates).
- Mac App Store apps: all 10 match `brew.ts`.
- bun globals and uv tools: already declared. Gems: stock system Ruby. Cargo: nothing installed.
- Fish abbreviations: already in `config.fish`. Fish completions: generated by bun, uv, fisher,
  and OrbStack.
- Text replacements: only the macOS default (`omw`).
- `/etc`: nothing hand-edited apart from the printer and fish in `/etc/shells` (the fish
  integration does that). No hosts entries, resolvers, `sudoers.d`, or Touch ID `sudo_local`.
- Fonts: Iosevka (fonts integration) and Atkinson Hyperlegible (cask).
- Firewall off, no DNS overrides on any interface.
- Input sources: U.S. plus the built-in palettes. Built-in keyboard modifier mapping: no-op.
- Finder, Dock, Terminal, Safari, Preview, Calendar, Notes: window state and usage counters
  beyond what's managed. Safari has the Develop menu on, but you browse in Zen.
- QDirStat: Qt writes every setting, so there's nothing to tell apart.
- Electron apps (Slack, Discord, Obsidian, Signal, 1Password, LosslessCut): only boilerplate keys.
- Claude Desktop config: preferences only, no MCP servers. `~/.claude.json`: app state.
- `~/.config/gh/hosts.yml`, `~/.docker/config.json`: auth (section 5).
- `~/.kube`, `~/.terraform.d`: empty.
- Menu bar item visibility (Battery, Wi-Fi): laptop defaults.
- OrbStack's `~/bin` and `/usr/local/bin` links: OrbStack recreates them.
- Google updater LaunchAgents: come back with the Chrome cask.
- Background tasks (Claude, Discord, Ghostty, Obsidian, OrbStack, Signal, Slack, Zed, Zen,
  BambuStudio, 1Password), Raycast's updater agent, Ghostty's dock tile, and the QLVideo
  Spotlight importer: each app registers these itself on first launch.
- Remote Login (SSH into this Mac): off, which is the macOS default.
