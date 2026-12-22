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
      `~/dev/snippets`,
      `~/tools` (SimpDL, the `ofscraper` binary, URL lists), `~/.hermes`. Back these up somewhere,
      or decide they're disposable.
- [ ] Raycast, right before the wipe: run "Export Settings & Data", and save the `.rayconfig` with the
      rest of the backup, never in this repo. Keep its password in 1Password.

## 1. New integrations (or extensions of existing ones)

- [x] **Extend `macosDefaults` to cover what it can't write today.** It handles scalar values in
      the normal domain only. Several items below need more:
  - `-currentHost` domains (modifier remap, screensaver idle time, tap to click)
  - dict and array values (symbolic hotkeys, Color Picker formats, IINA plugin order)
  - data blobs (AltTab's hold shortcut is an archived `NSData`)
  - keys with spaces need quoting in the `defaults write` command

- [x] **Login items:** managed by hand, because apps add themselves and what should start changes.
      `removeStaleLoginItems` (`hosts/integrations/macos/login-items.ts`) removes the ones whose
      app is gone, and leaves the rest alone.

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

- [x] **Printer.** Canon TS6420a over AirPrint, which advertises itself as "Canon TS6400 series".
      Declared with tsinfra's `printers` integration in `hosts/macbook.ts`.

- [x] **IINA plugins.** `iinaPlugins` (`hosts/integrations/macos/iina-plugins.ts`) keeps only your
      `iina-video-cleaner`, on its latest version, and `macos-defaults.ts` turns it on. Left out the
      three that come with IINA, which you don't use.

- [x] Skipped for now: Claude Code skills from the skills CLI (`gh-stack` and `openscreen-demo`),
      because Pi is taking over from Claude Code. `piSkills` installs both for Pi.

- [x] **Git repos.** `gitClones` (`hosts/integrations/git-clones.ts`) clones every repo of yours into
      `~/dev`, except archived ones, forks, and `share`. Your vault goes to `~/obsidian` and
      Parlay's `prevet` to `~/parlay/prevet`. Left out `~/tools/SimpDL`, which is someone else's.

## 2. Files to bring into the repo

- [x] Skipped for now, with the rest of Claude Code: `~/.claude/commands/cleanup-comments.md` and
      `~/.claude/skills/{pr-description,review-pr-findings,typescript}/SKILL.md`.
- [x] `~/bin/dev-cleanup.sh`: deleted, because it isn't needed. It was a copy of the public
      `jemishavasoya/dev-cleaner`.
- [x] `~/.config/cyberdrop-dl/config.yaml`: linked, with only the videos-only filter, because the rest
      was defaults. If you ever add a login or API key, that file needs sops.
- [x] **Zed extensions.** 20 are listed under `auto_install_extensions` in
      `hosts/files/zed/settings.json`, so Zed installs them itself. The other 13 were uninstalled.
      Zed doesn't remove an extension that's taken off the list.
- [x] `~/.orbstack/vmconfig.json`: written with only `mount_hide_shared`, not linked, because OrbStack
      replaces a link when it saves. Turned `data_allow_backup` (Time Machine) off, because Time
      Machine isn't set up. Turn it back on to include Docker volumes in a Time Machine backup.
- [x] **Raycast.** Not in the repo, because the export can include clipboard history and the repo is
      public. It's in the backup list at the top instead.
- [x] `~/.npmrc`: deleted, not managed. It held only an expired token, and `npm login` tokens last two
      hours. Run `npm login` when npm is needed by hand. Releases use `npm_ci_token` in CI.
- [x] `~/bin/iina-plugin`: left out. It's a link to IINA's plugin tool, made by hand.
- [x] `/usr/local/bin/tailscale`: nothing to do. The cask's installer creates it.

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
- [x] IINA: the `PluginEnabled.<id>: true` key for your own plugin. Left out `PluginOrder`, which IINA writes by
      itself.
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

- **Raycast import:** double-click the `.rayconfig` from the backup.
- **Drata agent:** enrollment.
- **"Launch at login" toggles inside 1Password and AudioWrangler.** They register themselves with
  macOS when you flip the switch in the app, and they keep nothing in defaults to write.
  (AltTab and Tailscale also register themselves, but their defaults keys in section 3 cover them.)
- **Automation permission** for the terminal to control System Events, the first time the
  stale login items step reads them. `plan` asks for it too, because the check reads the list.
- **Per-app notification settings:** stored in `com.apple.ncprefs` as opaque flags.

## 6. Junk to clean up (optional, a wipe removes it anyway)

- Leftover prefs and Application Support folders from about 60 apps you no longer have (Amazon
  Prime Video, Moonlight, Moom, Loop, Zoom, Microsoft Remote Desktop, Telegram, VLC, JetBrains,
  Cursor, Arc, Brave, Opera, Vivaldi, Edge, Firefox, Plex, qBittorrent, balenaEtcher, CCleaner,
  and more).
- `/Library/LaunchDaemons/com.launch.vlabelprinter.plist`: from a label printer app (Labelife)
  that's gone. 2023. It's still enabled and runs `launch-vlabelprinter-task.sh` as root.
- [x] Login items for apps you no longer have: Loop, Blip, LocalSend, BentoBox, boringBar,
      Onigiri. `removeStaleLoginItems` removed them.
- `/Applications/Banking.app`: an empty bundle with no `Contents`.
- [x] The duplicate Adobe Digital Editions 4.5: not a duplicate. `Adobe Digital Editions.app` is
      the installer's symlink to the 4.5 app.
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
