# MacBook audit (layer -1)

What's left before `hosts/macbook.ts` can rebuild this Mac, from a second audit on 2026-12-22. The goal: after a fresh
macOS install, run bootstrap and `tsinfra apply macbook`, and have the Mac set up the same way with as little manual
work as possible.

This replaces the finished audit from 2026-11-19, which is in git history (`git show 241dbf0:macbook-audit.md`). Steps
that can't be scripted are in the README, under "Reinstalling this Mac".

Work through the items in order, one at a time. When one is done, check it off and add what was decided.

`tsinfra plan macbook` on 2026-12-22 found no config drift, only updates for `opentofu` and `skills`. So everything
below is something the script doesn't cover, not something it gets wrong here.

## 1. Before the apply on a fresh Mac

- [x] **1.1 Say that the App Store sign-in comes first.** `bootstrap.sh` lists it before the apply command, and so does
      the README. The script doesn't check for it: without the sign-in, the apply fails, and that's fine.
  - Problem: `brewPackages` is the second step of the script. `brew bundle` exits with an error when an App Store app
    fails to install, so the step fails and the whole apply stops there.
  - How sure: this comes from reading Homebrew's and tsinfra's code, not from a test. The VM test can't catch it,
    because it skips App Store apps.
- [x] **1.2 Say what the macOS account has to be.** It's in the same two lists.
  - Problem: the script uses `homelab_password` from sops as the sudo password, so an account with another password
    fails. Shottr's `defaultFolder` in `macos-defaults.ts` is `/Users/adam/Documents`, so the account has to be named
    `adam`.

## 2. Gaps to fix in the script

- [x] **2.1 LinearMouse settings.** Redone from a fresh launch (0.14.0). `linearmouse.json` is linked, with pointer
      acceleration off and the tracking speed at 0.8. The menu bar, Dock, and update settings are in `macos-defaults.ts`.
  - LinearMouse saves through the link, so changes made in the app land in the repo.
  - LinearMouse puts the mouse's serial number in each new entry, and this repo is public. Remove it before committing.
    The entry still matches the mouse by vendor and product, and changing it in the app doesn't bring the serial back.
- [x] **2.2 `pi-vcc` config.** `pi-vcc-config.json` is linked. Every value in it is still `pi-vcc`'s default. `pi-vcc`
      adds new settings to the file by itself, and keeps the link when it does.
- [x] **2.3 Default browser.** Left as a manual step in the README. tsinfra's `fileHandlers` takes file extensions, not
      `http` and `https`, and macOS would ask to confirm the change anyway.
- [x] **2.4 Text files in Zed.** Added to `file-handlers.ts`: CSS, JavaScript, JSON, log, Markdown, shell, text, XML,
      and YAML files. `.ts` stays with IINA. macOS has no type for some extensions, like `.toml` and `.tsx`, so they
      can't be set.
- [x] **2.5 "Show menu bar background".** Added as `SLSMenuBarUseBlurredAppearance` in `macos-defaults.ts`. Confirmed
      with `bask defaults-diff`: turning the switch off removes the key.

## 3. Things to decide

- [x] **3.1 Adobe Digital Editions.** Removed on purpose.
- [x] **3.2 CameraController.** Its "Default" profile, which sets the white balance to 4000, is in `macos-defaults.ts`.
      The app never applies a profile by itself, so that's a manual step in the README.
- [x] **3.3 LosslessCut.** Left out, because its settings don't matter.
- [x] **3.4 Zen.** Copy the whole `~/Library/Application Support/zen` folder before a wipe, with Zen closed. The commands
      are in the README. A copy before a wipe is enough, so there's no regular backup.
  - Sync covers spaces, pinned tabs, bookmarks, and extensions, but not most extension data.
  - Zen's built-in backup (checked in 1.27.1b) copies neither the extensions' own storage nor `zen-sessions.jsonlz4`,
    which holds the spaces and pinned tabs.
- [x] **3.5 Work that exists only on this Mac.** Deleted the old local branches in `homelab`, `prevet`, `bask`,
      `adamhl.dev`, `configs`, and `inspectarr`. The only unpushed commits left are on `homelab`'s `main`, which has to be
      pushed for the VM test anyway (4.1).

## 4. The final VM test

- [ ] **4.1 Get ready for it.**
  - Push `main`, because the VM clones from GitHub.
  - Free up disk space. The macOS 27 image isn't downloaded, so the test needs 74 GB free. After clearing caches and
    old `node_modules` folders, this Mac has 73.8 GB. `~/Library/Caches/node-gyp` and `~/Library/Caches/jdtls` are
    another 600 MB that's safe to delete.
- [ ] **4.2 Run `bask vm-test`, then the one-liner and the apply.** The last passing run was on 2026-11-19, so
      everything added since is untested on a clean Mac, like Pi, Node, and the repo clones.
- [ ] **4.3 Check that sandboxed apps keep their settings.** The script writes an app's defaults before its first
      launch, when its container doesn't exist yet. Apple's docs say macOS moves them into the container on that
      launch, but this is untested. In the VM, open Shottr, ProtonVPN, and CameraController, then run
      `tsinfra plan macbook` again. Any drift means they were lost. Pure Paste, Menu Bar Calendar, and AudioWrangler are
      sandboxed too, but come from the App Store, so the VM can't test them.
- [ ] **4.4 Compare the VM with this Mac.** Take the same inventory in both and look at what differs. These settings
      need the VM's values, because I couldn't tell if you changed them:
  - `NowPlaying`, `VoiceControl`, and `ShowSuggestions` in `com.apple.controlcenter`, under `-currentHost`
  - The lock screen's password delay, which is 5 minutes here (`sysadminctl -screenLock status`)
- [ ] **4.5 Try the Zen restore.** Unpacking the backup is tested, but opening Zen with it isn't. Check the pinned tabs,
      the Tampermonkey scripts, and the Stylus styles. Don't change anything in that Zen, because it could sync back to
      this Mac.

## 5. Afterwards

- [ ] **5.1 Siri**, deferred to the next macOS reinstall by the first audit. "Listen for" and the keyboard shortcut
      should be off, and both are off here. Until it's scripted, it's a manual step in the README. To script it, run
      `bask defaults-diff` while toggling each one, then test that writing the keys works.
  - "Listen for": `VoiceTriggerUserEnabled` in `com.apple.Siri`, or `VoiceTrigger Enabled` in `com.apple.voicetrigger`.
    CIS's macOS 26 benchmark says only System Settings can turn it off.
  - Shortcut: `KeyboardShortcutSAE` or `KeyboardShortcutPreSAE` in `com.apple.Siri`, or symbolic hotkey 176.
- [ ] **5.2 Delete `~/macbook-audit-backups`** (38 MB), the app settings saved during the first audit, once nothing
      needs them.

## Left out on purpose

Decided in one of the two audits, so the next one doesn't have to bring them up again.

- **World of Warcraft:** not backed up or managed, including its addons and settings.
- **Login items:** apps add their own, and what should start changes. The script only removes ones whose app is gone.
- **Raycast's settings:** the export can include clipboard history, and this repo is public. It's in the README's backup
  list.
- **Claude Code's skills and `cleanup-comments` command:** Pi is taking over from it.
- **ForkLift's `viewSettings`:** ForkLift rewrites it in a different order every time.
- **AudioWrangler's device lists:** they change with every new device, and can hold hardware addresses.
- **ProtonVPN's `smartProtocol`:** it needs the system extension approved first.
- **Color Picker, Keka, and QDirStat:** nothing was changed from the defaults, or there's no way to tell.
- **KeepTop, Signal Shifter, and Brother iPrint&Scan:** they store only window and menu bar positions.
- **LosslessCut:** a few settings differ from its defaults, but they don't matter.
- **Adobe Digital Editions:** removed on purpose.
- **Jellyfin Media Player:** its settings looked like defaults.
- **Bambu Studio's presets:** they have IDs from your Bambu account, so they should come back when you sign in.
- **Tap to click before login (`com.apple.mouse.tapBehavior`):** nothing shows it's needed. Add it if tap to click is off
  after a reinstall.
- **Notification settings:** macOS stores them as flags nobody documents.
- **`~/.npmrc`:** npm logins last two hours, and releases use a token in CI. Run `npm login` when it's needed.
- **Rust and the Hermes agent:** not used anymore.
