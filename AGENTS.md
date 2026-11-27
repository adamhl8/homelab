# AGENTS.md

## tsinfra

- **Run tsinfra directly, never through a bask task.** The global `tsinfra` that `hosts/macbook.ts` installs starts the
  project's copy from `node_modules`, so `tsinfra plan macbook` runs the version in `bun.lock` and keeps its exit codes,
  like 2 for drift. The bootstrap command is the exception: it uses `bunx tsinfra apply macbook`, because a fresh Mac
  has no global tsinfra until that first apply installs it.
- **Put values in the command text, and quote them by hand when the quoting is simple.** A value we wrote ourselves,
  like an app path with a space, goes in as `"${app}"`. Use `env` for anything that needs real escaping, like a script
  full of quotes and `$`, and for anything whose shape we can't know, like data from an API or a path parsed from
  command output. Command output in a known format, like package names, can go in as `"${name}"` too. Don't pull in an escaping helper like `Bun.$.escape`. This is looser than tsinfra's README, which
  sends a path with spaces through `env` too.

## Node (`hosts/integrations/node.ts`)

- **Never use `fnm`'s own "latest".** `fnm list-remote --latest` and `fnm install --latest` include pre-releases, like
  `v27.0.0-alpha`. `nodeVersions` reads Node's release index instead, and matches specs with Bun's `semver`, whose `*`
  range leaves pre-releases out.

## macOS (`hosts/macbook`)

- **Only declare a setting in `macos-defaults.ts` that was chosen on purpose and differs from macOS's default.** Leave out
  keys macOS writes by itself, and settings whose real key is unclear. Work those out with `bask defaults-diff` later.
- **Keep `hosts/integrations/macos/defaults/README.md` current, and only about usage.** It's for someone calling
  `macosDefaults`, which is meant to become shared. How it works goes here or in the code.
- **Declare system hotkeys under `hotkeys` in `macos-defaults.ts`.** Use `com.apple.symbolichotkeys` only for one
  `hotkeys` can't express, like one with an arrow key.
- **A shortcut names a character, and the host's layout decides which key types it.** A character code says which
  character, a key code says which physical key, and a layout maps key codes to characters. macOS stores a shortcut as
  the character code, the key code, and the modifiers. The character is the one the key types without Shift, like `/`
  for Cmd-?. `lookUpKeyCodes` finds the key code on the host, so nothing depends on a U.S. layout. Keys that don't type a
  character, like the arrows, aren't supported, because macOS stores an extra modifier flag for some of them.
- **Run `bask hotkeys-generate` after a macOS upgrade and read the diff for new hotkeys.** It rewrites `ids.json` in
  `hosts/integrations/macos/defaults/hotkeys` from Apple's shortcut tables.
- **Set file handlers through the Launch Services API, never by editing its plist.** `lsd` keeps handlers in memory
  and overwrites `com.apple.launchservices.secure.plist` from that state, so a `defaults write ... LSHandlers` entry it
  didn't load reads as set until `lsd` next saves, then vanishes. `fileHandlers` calls
  `LSCopyDefaultRoleHandlerForContentType` and `LSSetDefaultRoleHandlerForContentType` through JXA instead.
- **A handler change only counts once macOS has applied it.** On macOS 27, Launch Services treats every content type
  we've tried as protected, so a call from `osascript` returns success but only asks `CoreServicesUIAgent` to prompt the
  user. The agent applies the change after they agree. `fileHandlers` sends every change at once, because macOS groups
  some into one prompt, then `waitForHandlers` polls until they've all taken effect. IINA's own button makes the same
  call and gets the same prompts. The log shows the decision as
  `_LSCheckEntitlementValueForChangingDefaultHandler: result=NO: scheme or content type is protected`.
- **Keep `fileHandlers` to lists of extensions, and decide which ones in `hosts/macbook/file-handlers.ts`.** No rule for
  "everything an app opens" fits every app. IINA's document types rank GIFs and folders as its default, so its rule
  reads its imported types instead, like its own button does. `readInfoPlist` only fetches a key, and each app's rule is
  its own function.
- **Set only an extension's preferred type,** because that's the type its files get. The other types that list it can be
  the preferred type of another extension.
- **Keka comes from its cask, not the App Store,** because the VM test skips App Store apps.
- **Write JXA as typed TypeScript functions, not strings.** `toJxa` in `hosts/integrations/macos/shared/jxa.ts` sends
  `fn.toString()` to `osascript` through `env`, because Bun strips the types on load. Each function must be
  self-contained, because only its own source reaches `osascript`.
- **`macosDefaults` reads and writes through `CFPreferences` in JXA, never the `defaults` CLI.** Values travel as JSON in
  the `SCRIPT` env var, so a key or a string needs no quoting. Types compare exactly, so a stored `1` doesn't match a
  wanted `true`. Check what an app stores with `defaults read-type` before declaring a key. A 32-bit float, like the
  Dock's `autohide-delay`, is read at its own precision, so `0.2` matches.
- **Put `-currentHost` defaults under `currentHost` in `macos-defaults.ts`.** They belong to this Mac's hardware and live
  in `~/Library/Preferences/ByHost`, and macOS reads each setting from only one of the two places. Nothing can detect
  which one a setting uses, so it has to be declared. `bask defaults-diff` shows which one a settings toggle wrote.
  The check reads each key from both places and warns, through `h.log.warn`, about one that's set only in the place it
  isn't declared in. A key set in both gets no warning, because some settings live in both.
- **A dict value in `macos-defaults.ts` merges at every level.** The check narrows the stored dict to the listed keys,
  and the fix sets only those. Unlisted keys are left alone, and `null` removes a key. Every other value, arrays
  included, replaces the stored one. The lint config bans `null`, so each one needs an inline `unicorn/no-null`
  suppression.
- **Convert `count` with `Number` in the JXA scripts.** The bridge hands it back as a string, so `count === 0` is never
  true.
- **Sandboxed apps keep their defaults in their container.** `CFPreferences` only looks in `~/Library/Preferences`, so
  the scripts address a domain by its plist path under `~/Library/Containers/<domain>/Data/Library/Preferences` when
  that folder exists. Shottr is one of these. Group containers aren't handled. `-currentHost` defaults for a sandboxed
  app throw, because `CFPreferences` ignores the host for a plist path.
- **`defaults.test.ts` runs the real `tsinfra` against throwaway `dev.homelab.defaults-test.*` domains.** Each test
  deletes its domain, its `ByHost` plist, and any container folder it made. It's skipped off macOS, because CI runs on
  Ubuntu.
- **Only Finder can handle `public.folder`.** Since macOS 26.6.2, Launch Services rejects any other app for it with
  status `-50`, and the log says `bindable public.folder failed validation`. ForkLift's docs still suggest the
  `LSHandlers` trick, but it never takes effect. `NSFileViewer` in `MACOS_DEFAULTS` is what sends Reveal in Finder to
  ForkLift, and folders opened from the Desktop or Dock still go to Finder.
