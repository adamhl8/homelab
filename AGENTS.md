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
- **Read and change the host with commands, and do the rest in TypeScript.** A script runs on the control machine, so
  `Bun.file` and `node:fs` read that machine, not the host. They seem to work for `macbook`, where the two are the same,
  but would read the wrong machine for a host over SSH. Get a file's text with `cat` through `read` or `inspect`, then
  parse, filter, and compare it in TypeScript, like JSON with an ArkType schema, instead of with `jq`, `sed`, or `awk`.
  Use a host tool to parse only what TypeScript can't easily, like `plutil` for a binary plist. Bun's file APIs are right
  for the repo's own files.
- **Use tsinfra's own integration when it ships one,** from `tsinfra/integrations/*`. `hosts/integrations/` holds only
  what tsinfra doesn't ship: git config and SSH keys, which tsinfra keeps as recipes, plus files, fish, fonts, and Node.
  Fix or extend a built-in one in `~/dev/tsinfra`, not here.

## Pi (coding agent)

- **Keep the Pi setup separate from the Claude Code one, even where it duplicates it.** Both run side by side for now,
  and Pi has to work alone if Claude Code goes. Don't point Pi at `~/.claude` files.
- **Pi comes from `bunGlobals`, so tsinfra updates it, not `pi update`.**
- **Keep Pi's config in the repo and link it into `~/.pi/agent` with `linkFiles`,** so changes Pi writes land in the
  repo. `skills/` and `prompts/` are linked as whole folders, so a new skill or prompt lands in the repo too.
- **Add a third-party skill to the `piSkills` list in `hosts/macbook.ts`, not with `npx skills add` by hand.** The skills
  CLI can't restore global skills from its lock file.
- **`piSkills` updates by running `skills add` again, not `skills update`.** `skills update` fetches only the skill's
  folder, and that finds nothing in some repos, like arktype's.

## Node (`hosts/integrations/node.ts`)

- **Never use `fnm`'s own "latest".** `fnm list-remote --latest` and `fnm install --latest` include pre-releases, like
  `v27.0.0-alpha`. `nodeVersions` reads Node's release index instead, and matches specs with Bun's `semver`, whose `*`
  range leaves pre-releases out.

## macOS (`hosts/macbook`)

- **Only declare a setting in `macos-defaults.ts` that was chosen on purpose and differs from macOS's default.** Leave out
  keys macOS writes by itself, and settings whose real key is unclear. Work those out with `bask defaults-diff` later.
- **Check what an app stores with `defaults read-type` before declaring a key.** `macosDefaults` compares types exactly,
  so a stored `1` doesn't match a wanted `true`.
- **Declare system hotkeys under `hotkeys` in `macos-defaults.ts`.** Use `com.apple.symbolichotkeys` only for one
  `hotkeys` can't express, like one with an arrow key.
- **Put `-currentHost` defaults under `currentHost` in `macos-defaults.ts`.** macOS reads each setting from only one of
  the two places, and nothing can detect which, so it has to be declared. `bask defaults-diff` shows which one a
  settings toggle wrote.
- **Each `null` in `macos-defaults.ts` needs an inline `unicorn/no-null` suppression,** because the lint config bans
  `null` and it's how `macosDefaults` removes a key.
- **Decide which extensions each app gets in `hosts/macbook/file-handlers.ts`.** No rule for "everything an app opens"
  fits every app, so each app's rule is its own function. IINA's document types rank GIFs and folders as its default,
  so its rule reads its imported types instead, like its own button does.
- **Keka comes from its cask, not the App Store,** because the VM test skips App Store apps.
- **Only Finder can handle folders.** `NSFileViewer` in `MACOS_DEFAULTS` is what sends Reveal in Finder to ForkLift, and
  folders opened from the Desktop or Dock still go to Finder. ForkLift's docs still suggest the `LSHandlers` trick, but
  it never takes effect.
