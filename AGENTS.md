# AGENTS.md

## tsinfra

- **Run tsinfra directly, never through a bask task.** The global `tsinfra` that `hosts/macbook.ts` installs starts the
  project's copy from `node_modules`, so `tsinfra plan macbook` runs the version in `bun.lock` and keeps its exit codes,
  like 2 for drift. The bootstrap command is the exception: it uses `/opt/homebrew/bin/bunx`, because a fresh Mac
  has no global tsinfra until that first apply installs it.
- **Never run `tsinfra apply` from a git worktree.** `linkFiles` links to the checkout it runs from, so the dotfiles would
  point into the worktree and break once it's removed.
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
- **Make a `run` show what changed, and nothing when nothing did.** Return only those lines from its function, or work
  them out when the command doesn't say, like `piSkills` does. Use a plain command when its output is already that short,
  like `fisher update`.
- **Use tsinfra's own integration when it ships one,** from `tsinfra/integrations/*`. `hosts/integrations/` holds only
  what tsinfra doesn't ship: git config and SSH keys, which tsinfra keeps as recipes, plus files, fish, fonts, and Node.
  Fix or extend a built-in one in `~/dev/tsinfra`, not here.

## Layout (`hosts/`)

- **An integration knows how to do something, and a setup function knows what I want.** An integration in
  `hosts/integrations/` works on any host, or any Mac when it's in `macos/`, even if only one host uses it now. It takes
  everything specific to me as an argument, so it never imports from `hosts/macbook/`, reads a secret, or names my repos.
  General helpers that aren't integrations go in `hosts/lib/`.
- **Give each app or tool one module with one `setup*` function,** which `hosts/macbook.ts` calls on one line, so removing
  that line stops managing it. It calls integrations, and has its own steps where an integration isn't needed. All of the
  app's links, settings, and commands go in it. `brew.ts`, `bun.ts`, and the Dock's list are the exceptions, because each
  has to be one list.
- **Leave code that takes nothing from me in its setup function,** like how TinkerTool gets installed, because the setup
  function around an integration for it would be empty. Pull it out once another host needs it.
- **Put a module's files in a folder beside it with the same name,** like `fish/config.fish` for `fish.ts`. A module with
  no files has no folder.
- **Write a repo path in full, from a root in `hosts/lib/paths.ts`,** as a template string, like `${MACBOOK}/apps/zed`. A
  module names its own folder in a constant, like `ZED`, and builds the rest from that. Don't use `import.meta.dir`, except
  in a test that loads its own fixtures, or a standalone script outside `hosts/` that needs its own folder.
- **Put anything with a window in `apps/`,** including development tools like Ghostty and Zed.
- **Keep other files out of `pi/skills/`, `pi/prompts/`, `pi/workflows/`, and `bin/`,** because everything in them is linked
  into the home folder.

## Command keys in the terminal

- **Ghostty and Zed send the same real Command key sequences, and each program binds them itself.** Fish binds them in
  `config.fish`, Pi in `keybindings.json`, and Micro in `micro/bindings.json`. Add a new one to `ghostty/config`, Zed's
  `keymap.json`, and each program.
- **Bind every sequence the terminals send in Micro.** It types part of an unbound one into the file as text.
- **Cmd+C doesn't reach Micro in Ghostty.** `performable:` passes the key on, but Ghostty encodes Command with a letter
  only for programs that use the Kitty keyboard protocol, and Micro doesn't.

## Pi (coding agent)

- **Check what was turned down before suggesting a Pi package, with `git show 904779b:pi-packages.md`.** We went through
  every category and trimmed the file afterwards. It now lists only what's left to look at.
- **Pi's image paste keeps Ctrl+V,** because Zed sends that when the clipboard holds an image.
- **Cmd+C reaches Pi only when the terminal has no selection of its own to copy.** `ghostty` and Zed's `keymap.json` pass
  it on, and `keybindings.json` binds it. Keep `fullscreenCopyOnSelect` off, because with it on, Cmd+C copies Pi's last
  reply instead of the selection.
- **Pi comes from `bunGlobals`, so tsinfra updates it, not `pi update`.**
- **Keep Pi's config in the repo and link it into `~/.pi/agent` with `linkFiles`,** so changes Pi writes land in the
  repo. `skills/`, `prompts/`, and `workflows/` are linked as whole folders, so a new file in them lands in the repo too.
- **Link each of our own Pi extensions as a file, not the `extensions/` folder,** because packages keep files in
  `~/.pi/agent/extensions` too. The `@earendil-works/*` dev dependencies are only for type checking, because Pi supplies
  those modules itself.
- **`separator.ts` is also listed under `extensions` in `settings.json`, so that it loads before everything else.** Pi shows
  widgets in the order they were set, and the line has to be above all of them. Pi loads the extensions listed there first,
  and doesn't load them again from the folder.
- **Add a Pi package with `pi install`, which lists it under `packages` in the linked `settings.json`.** Pi installs a
  missing package at startup, and tsinfra runs `pi update --extensions` on every apply to update them.
- **Subagents come from the `pi-subagents` package, and its settings are in two files.** `subagents` in `settings.json`
  sets up the agents, and `subagents.json`, linked as the extension's `config.json`, sets up the extension itself.
- **`disableBuiltins` turns off every built-in subagent except the ones with an entry under `agentOverrides`.** An entry
  needs at least one field, so an agent kept as it is has `"disabled": false`.
- **`delegate` is the general-purpose subagent.** Built-in subagents skip the global `AGENTS.md` and the skills list by
  default, so the settings turn those on.
- **Subagents load only the extensions in `subagents.defaultExtensions`, so decide for each new Pi package whether to add
  it there.** The entries are paths to the files under `pi.extensions` in the package's `package.json`. An
  agent with a fixed tool list also needs the package's tools in that list.
- **`delegate` and `worker` have `"tools": "inherit"`, so they get every tool from the packages in `defaultExtensions`.** The
  other agents keep the fixed tool list they come with. A `tools` list in `agentOverrides` replaces that list instead of
  adding to it.
- **Keep `worker` on, because Pi picks it for the editing step in workflow scripts.** With it off, those scripts are refused.
- **Keep `pi-background` out of `defaultExtensions`.** It moves a subagent's slow command to the background, and
  `pi-subagents` then closes the subagent and kills the command.
- **After changing something in `/voice-settings`, move `~/.pi/agent/pi-voice.json` over the repo's copy and apply.** Pi
  Voice saves by replacing the link with a new file, and tsinfra fails on that file until it's moved.
- **`dictation.ts` treats any text an extension pastes into the prompt as dictation, and sends it to Haiku to clean up.**
  Only Pi Voice does that now. Check a new Pi package for `pasteToEditor` before adding it, because Pi doesn't say which
  extension the text came from.
- **When dictation keeps getting a name wrong, put the name in backticks in that project's `AGENTS.md`.** Cleanup learns
  names from the project's file names and from the text in backticks in the agent's instructions and the recent
  conversation, so there's no word list to keep up.
- **Give the dictation cleanup model only names, never the agent's instructions or the conversation.** With those, it
  answers the dictation as if it were the agent, and `pi-anthropic-auth` prints a warning over the screen.
- **`learn.ts` runs `/learn` by itself after 200k tokens of new context,** counted from its own hidden message in the
  session, across compactions. Change `LEARN_TOKEN_LIMIT` if it comes up too often. Its instructions for Pi and
  the subagent are in `learn/instructions.ts`.
- **`/learn` shows its suggestions in its own checklist, not `ask_user_question`.** That dialog draws every description in
  gray, and needs two to four options per question. The checklist opens from a `tool_result` handler, which waits for the
  picks and hands them to Pi as the subagent's result.
- **`/workflow` guides the agent through the stages of a workflow in `workflows/`, like `feature.yaml`, and never enforces
  them.** When to ask, commit, or skip a stage is up to the prompts, which are in that file or in the folder named after
  it. Add checks to the code only if the agent often moves on without asking. The only check so far is that a run needs
  a name before its stages can change, because it has no folder to save them in until then.
- **Try a changed workflow prompt on real work.** Running a whole workflow with a real model only to test it takes a lot of
  time and tokens. The automated tests use a scripted model.
- **Keep `workflow.ts` out of `defaultExtensions`.** Only the main session moves through the stages.
- **Pi Voice's model isn't in the repo.** On a new Mac, `/voice-settings` offers to download it again.
- **Keep `rpiv-ask-user-question` out of `defaultExtensions`.** Subagents have no way to show you a question.
- **`defaultTools` keeps codemode on even without MCP servers.** Pi turns it on by itself only while a server is enabled in
  `mcp.json`. Leave `codemode.mode` at its default, because `only` pushes nearly every tool call through a script and
  barely shrinks the request.
- **Keep `openscreen` off in `mcp.json`, and turn it on from `/mcp` for a demo.** Pi starts every enabled local server in
  every session, and each copy of Openscreen takes about 100 MB. `/mcp` saves the change to the repo, so turn it off again
  afterwards.
- **Don't give a subagent MCP servers.** Subagents can't reach them through codemode, even with `"tools": "inherit"`. An
  `mcp:<server>` entry in `tools` works, but declares every tool up front, which costs about 260k tokens for Linear.
- **Keep `webSearch.allowedProviders` in `web-search.json` set to only `exa`.** Without it, a search that Exa can't answer
  can go to OpenAI and be billed to the `OPENAI_API_KEY` from `config.fish`.
- **`pi-web-access` sends YouTube links, local videos, and PDFs to Gemini.** Pi gets a plain transcript with `yt-dlp`
  instead, as its global `AGENTS.md` says.
- **Video uses `gemini-3.5-flash-lite` because the package's default, `gemini-3.6-flash`, was overloaded when we set it up.**
  PDFs always use the default, and fall back to plain text without a warning when Gemini fails.
- **The `researcher` subagent needs all four `pi-web-access` tools, so don't turn off `source_check`.** It can't run when
  one is missing.
- **`pi-lens` is trimmed to type errors, oxlint errors, and tools for navigating, reading, and ast-grep.** `bask lint`
  does the formatting, fixes, knip, and tests. Its new features can arrive switched on, so check its changelog when it
  starts doing something extra.
- **Don't name the global pi-lens config `pi-lens.json` in the repo.** That's an old name for a project's config, so in a
  worktree pi-lens reads the copy as one and warns about it.
- **The `pi-lens` tools are missing from Pi's tool list on purpose.** `tools.exposure` in `pi-lens-global.json` keeps their
  descriptions out of every request. Pi calls them from codemode, or loads them with `tool_search`, which `pi-subagents`
  turns on. Errors after an edit still show up by themselves.
- **`pi-lens` installs linters and language servers by itself unless the `PI_LENS_DISABLE_*` variables in `config.fish`
  are set.** It has no config setting for that.
- **Add a new model to `enabledModels` before making it the default.** Pi ignores a `defaultModel` that isn't on that list,
  and starts with the first model listed. The list also keeps OpenAI's and Google's models out of `/model`, where they'd
  show because `config.fish` sets their API keys. Tab in `/model` still shows every model.
- **`pi-compress` does the compacting, and Pi's `compaction` settings decide when.** `reserveTokens` is the space to keep free,
  so 600k compacts at 400k. It assumes a 1M context window. A model with 600k or less would compact constantly, so give
  one its own value under `compaction.modelOverrides`.
- **Keep `pi-compress` out of `defaultExtensions`.** Subagents use Pi's own compaction, at the same trigger.
- **Add a third-party skill to the `piSkills` list in `hosts/macbook/pi.ts`, not with `npx skills add` by hand.** The
  skills CLI can't restore global skills from its lock file.
- **`piSkills` updates by running `skills add` again, not `skills update`.** `skills update` fetches only the skill's
  folder, and that finds nothing in some repos, like arktype's.
- **`cc-safety-net` checks a package's own shell tool only when it's listed under `command_tools`.** `hosts/macbook/pi.ts`
  lists `bg_run`. Check each new Pi package for a tool that runs commands, and add it there.
- **To get past a `cc-safety-net` block once, type the command yourself with `!`,** like `!cat .env`. It checks only the
  agent's tool calls, and Pi still sees the output. To allow a file for a whole project, list it under
  `secret_protection.allow_paths` in that project's `.cc-safety-net/policy.json`, which applies from the next tool call.
- **Load only the commands from `visual-explainer`.** Its tool tells Pi to offer a visual explanation after any big change.
  With the tool and the skill off, nothing is in context until a command runs. Pi then finds the skill's files itself.
- **Pi's browser is the `agent-browser` CLI and its skill, not a Pi package.** If its background process is force-killed,
  its Chrome keeps running, and neither `agent-browser close` nor `doctor` stops it. Stop that Chrome by hand.

## Node (`hosts/integrations/node.ts`)

- **Never use `fnm`'s own "latest".** `fnm list-remote --latest` and `fnm install --latest` include pre-releases, like
  `v27.0.0-alpha`. `nodeVersions` reads Node's release index instead, and matches specs with Bun's `semver`, whose `*`
  range leaves pre-releases out.

## macOS (`hosts/macbook/macos.ts`)

- **Only declare a default that was chosen on purpose and differs from the one macOS or the app starts with.** Leave out
  keys macOS writes by itself, and settings whose real key is unclear. Work those out with `bask defaults-diff` later.
- **Check what an app stores with `defaults read-type` before declaring a key.** `macosDefaults` compares types exactly,
  so a stored `1` doesn't match a wanted `true`.
- **Declare system hotkeys under `hotkeys`.** Use `com.apple.symbolichotkeys` only for one
  `hotkeys` can't express, like one with an arrow key.
- **Put `-currentHost` defaults under `currentHost`.** macOS reads each setting from only one of
  the two places, and nothing can detect which, so it has to be declared. `bask defaults-diff` shows which one a
  settings toggle wrote.
- **Each `null` passed to `macosDefaults` needs an inline `unicorn/no-null` suppression,** because the lint config bans
  `null` and it's how `macosDefaults` removes a key.
- **Decide which extensions an app gets in its own module.** No rule for "everything an app opens" fits every app, so
  each app's rule is its own function, like `iina/extensions.ts`. IINA's document types rank GIFs and folders as its default,
  so its rule reads its imported types instead, like its own button does.
- **Keka comes from its cask, not the App Store,** because the VM test skips App Store apps.
- **Only Finder can handle folders.** `NSFileViewer` in `forklift.ts` is what sends Reveal in Finder to ForkLift, and
  folders opened from the Desktop or Dock still go to Finder. ForkLift's docs still suggest the `LSHandlers` trick, but
  it never takes effect.
- **Put a macOS setting that's there because of an app in that app's module, not in `macos`,** like the hotkeys turned off
  for Shottr, `NSFileViewer` for ForkLift, and each app's file handlers. Give each app's `macosDefaults` and
  `fileHandlers` calls a `label`, because a host can't have two steps with the same name.
- **Don't list an extension in two apps' modules.** Nothing catches it, and each apply would switch it back and forth.
