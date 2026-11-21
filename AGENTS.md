# AGENTS.md

## tsinfra

- **Run tsinfra directly, never through a bask task.** The global `tsinfra` that `hosts/macbook.ts` installs starts the
  project's copy from `node_modules`, so `tsinfra plan macbook` runs the version in `bun.lock` and keeps its exit codes,
  like 2 for drift. The bootstrap command is the exception: it uses `bunx tsinfra apply macbook`, because a fresh Mac
  has no global tsinfra until that first apply installs it.
- **Put values in the command text, and quote them by hand when the quoting is simple.** A value we wrote ourselves,
  like an app path with a space, goes in as `"${app}"`. Use `env` for anything that needs real escaping, like a script
  full of quotes and `$`, and for anything whose shape we can't know, like data from an API or a path parsed from
  command output. Don't pull in an escaping helper like `Bun.$.escape`. This is looser than tsinfra's README, which
  sends a path with spaces through `env` too.

## macOS (`hosts/macbook`)

- **Set file handlers through the Launch Services API, never by editing its plist.** `lsd` keeps handlers in memory
  and overwrites `com.apple.launchservices.secure.plist` from that state, so a `defaults write ... LSHandlers` entry it
  didn't load reads as set until `lsd` next saves, then vanishes. `fileHandlers` calls
  `LSCopyDefaultRoleHandlerForContentType` and `LSSetDefaultRoleHandlerForContentType` through JXA instead.
- **Write JXA as typed TypeScript functions, not strings.** `toJxa` in `file-handlers.ts` sends `fn.toString()` to
  `osascript` through `env`, because Bun strips the types on load. Each function must be self-contained, because only
  its own source reaches `osascript`.
- **Only Finder can handle `public.folder`.** Since macOS 26.6.2, Launch Services rejects any other app for it with
  status `-50`, and the log says `bindable public.folder failed validation`. ForkLift's docs still suggest the
  `LSHandlers` trick, but it never takes effect. `NSFileViewer` in `MACOS_DEFAULTS` is what sends Reveal in Finder to
  ForkLift, and folders opened from the Desktop or Dock still go to Finder.
