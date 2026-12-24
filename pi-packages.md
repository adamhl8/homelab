# Pi packages

Going through the Pi package list one category at a time to see what's worth adding, started in December 2026. This
records what was decided and why, so nothing gets suggested twice. What's installed is in
`hosts/macbook/files/pi/settings.json`, and how it's set up is in `AGENTS.md`.

**Next up:** every category is done. What's left is the "Come back to" sections and the ideas.

## Ideas to build ourselves

**Learn:** save what a session taught to `AGENTS.md` before it's lost. Nothing is built yet.

1. A `/learn` prompt that looks back over the session and writes lasting decisions, conventions, and gotchas to the
   project's `AGENTS.md`.
2. Run it by itself before every compaction, both automatic and `/compact`.
3. Many sessions never compact, so also add a line to Pi's global `AGENTS.md` that tells it to suggest `/learn` when the
   task looks done.

Notes for building it:

- Pi's `session_before_compact` event fires before every kind of compaction and waits for the extension. `pi-compress`
  uses it to write the summary, so ours must not return one.
- Compaction doesn't delete anything from the session file, so learning could also run just after it, without holding it
  up.
- It could make its own model call, like `dictation.ts` does, so it doesn't add to a context that's already full.
- Decide whether it writes to `AGENTS.md` directly or shows the change first.
- Pi's global `AGENTS.md` already says to save lasting decisions during the work. This catches what that misses.
- [`@mblarsen/pi-idle-learn`](https://www.npmjs.com/package/@mblarsen/pi-idle-learn) is the closest package to borrow
  from. It reviews a session after 10 idle minutes and suggests `AGENTS.md` changes as a diff.
- [`compact-adviser`](https://www.npmjs.com/package/compact-adviser) judges when a task looks finished, which could help
  decide when to suggest `/learn`. It sends the session to an outside service, so only borrow the approach.

## Come back to: skills

Go through skills on their own, separately from the packages. Add the picks through `piSkills` in `hosts/macbook.ts`.

- [`mattpocock/skills`](https://github.com/mattpocock/skills) has about 40 engineering skills, to pick from one by one.
  `retro` is close to the learn idea above, and `improve-codebase-architecture` looks for structure problems. Check which
  other skills each one needs, and whether it overlaps with superpowers.
- [`impeccable`](https://github.com/pbakaus/impeccable) critiques, audits, and polishes web pages, and works best on ones that
  already exist. It started out from `frontend-design`, so decide whether it replaces that skill. It downloads its own
  program, checks for updates every day, and adds files to each project. To try only its checker, run
  `npx impeccable detect <url>`. Compare `piSkills` with the npm package, `@herbertgao/pi-impeccable`.

### Review skills

Compare what's out there for reviewing code. `/parallel-review` from `pi-subagents` is what's on now. It found all six
planted bugs in a small test project.

- **In `pi-subagents` already, but turned off:** `/review-loop`, `/parallel-cleanup`, and `/council`, which is for decisions
  rather than code changes. Turn one on in
  `settings.json`, the way `/parallel-review` is.
- [`@nicknisi/pi-llm-council`](https://www.npmjs.com/package/@nicknisi/pi-llm-council): several models review the same
  change separately and score it, with `/council review`. It adds two tools and a skill. Its default models include
  OpenAI's and Google's, which would be billed to the API keys in `config.fish`, so set `review.models` first.
- [`mattpocock/skills`](https://github.com/mattpocock/skills) has a `code-review` skill.
- [`earendil-works/pi-review`](https://github.com/earendil-works/pi-review): `/review` from the makers of Pi, with one
  reviewer in the current session.
- [`bug-hunter`](https://github.com/codexstar69/bug-hunter): one agent finds bugs, one argues against them, one decides.
- Claude Code's `/code-review` is the one to compare them against.

### Before the audit

Count how often each skill gets used, from the saved Pi and Claude Code sessions. Pi saves every tool call,
so look for the ones that read a `SKILL.md`.

## Come back to: other packages by the same authors

Some authors keep a whole set of Pi packages in one repo, and packages by the same author tend to work well together.
Go through each set and see if anything else is worth adding.

- **We already use one or more from:** [`pringled/pi-extensions`](https://github.com/pringled/pi-extensions) (`pi-polish`,
  `pi-background`, `pi-heads-up`, `pi-tasklist`, `pi-next-prompt`, `pi-compress`, `pi-away`), [`nicknisi/pi-extensions`](https://github.com/nicknisi/pi-extensions),
  [`narumiruna/pi-extensions`](https://github.com/narumiruna/pi-extensions),
  [`kaushikgopal/pi-kaush`](https://github.com/kaushikgopal/pi-kaush),
  [`juicesharp/rpiv-mono`](https://github.com/juicesharp/rpiv-mono), and
  [`patrick-lindemann/pi-extensions`](https://github.com/patrick-lindemann/pi-extensions).
- **Separate repos, same author:** [`nicobailon`](https://github.com/nicobailon) makes `pi-subagents` and `pi-web-access`.
- **Looked at, but none installed:** [`tmustier/pi-extensions`](https://github.com/tmustier/pi-extensions).
- **We use something else by the author:** [`gotgenes/pi-packages`](https://github.com/gotgenes/pi-packages) and
  [`sherif-fanous/pi-extensions`](https://github.com/sherif-fanous/pi-extensions).
- **Done:** `pringled/pi-extensions`, and `nicknisi/pi-extensions`. From the second we use `@nicknisi/pi-session-name`,
  `@nicknisi/pi-pin-last-prompt`, and `@nicknisi/pi-save-md`.
  `pi-llm-council` is under the review skills above.
- **Next:** `narumiruna/pi-extensions`.
- Then look at the other big sets that came up in the categories.

## Come back to: sessions from another device

Find a way to open or resume the Pi sessions running on the MacBook from another device.

- Tailscale is already on the MacBook, so nothing needs to be open to the internet.
- Look at [`pi-mobile`](https://www.npmjs.com/package/pi-mobile), which opens running terminal sessions on a phone, and
  [`@ygncode/pi-web`](https://www.npmjs.com/package/@ygncode/pi-web), which continues sessions in any browser. Both work
  over Tailscale. We'd rather not use `tmux`.
- [Pi GPUI](https://github.com/bytesbay/pi-gpui) was the best desktop app in category 50, if a window ever sounds better than
  the terminal. It runs the installed Pi with the same sessions.

## Only if the need comes up

- **[`@juicesharp/rpiv-args`](https://www.npmjs.com/package/@juicesharp/rpiv-args):** `$1`, `$ARGUMENTS`, and commands
  that run first, inside skills. Pi only adds what you type to the end of a skill. No skill we have uses these yet.
- **[`pi-prompt-template-model`](https://www.npmjs.com/package/pi-prompt-template-model):** a prompt that always runs on
  its own model or thinking level.
- **[`pi-tidy`](https://www.npmjs.com/package/pi-tidy):** folds a whole run into one line. It would replace `pi-polish`
  if long runs feel cluttered.
- **[`pi-custom-agents`](https://www.npmjs.com/package/pi-custom-agents):** your own repeatable routine in one file, like plan,
  pause for you, build, and run a check until it passes. It can't replace `pi-subagents`, because Pi can't start one with
  any task it likes, and each agent loads every package.
- **Artifacts:** local web pages made by Pi, with comments that go back to it.
  [`@nicknisi/pi-artifacts`](https://www.npmjs.com/package/@nicknisi/pi-artifacts) is the small one, for reports and
  diagrams. [`pi-open-artifacts`](https://www.npmjs.com/package/pi-open-artifacts) adds slides, spreadsheets, and
  whiteboards, but it's 122 MB, runs a background program, and sends usage counts by default.
- **[`agent-desktop`](https://github.com/vercel-labs/agent-desktop):** `agent-browser`'s sibling for Mac apps, which lets
  Pi read, click, and type in them. Add it the same way, through `bunGlobals` and `piSkills`. Pi has no permission
  prompts, so it could act in any open app. Check its open Mac bugs first, like
  [typing into browser fields](https://github.com/vercel-labs/agent-desktop/issues/953).
- **Permissions:** `cc-safety-net` blocks dangerous commands and secret files. Permission prompts are set aside for now.
- **Hold-to-talk:** set aside. Pi Voice's developers say live transcription is coming.

### FFF (`@ff-labs/pi-fff`)

From reading version 0.12.1 and its open issues. It hasn't been run yet. FFF is a file and text search that forgives typos
and ranks the files you use most first, for Pi's searches and the `@` file picker. Skipped because of the wrong results
below. Those bugs were still open on December 24, so check them first.

- **Setup:** use `override` mode in `~/.pi/agent/pi-fff.json`. It names the tools `grep` and `find`, and Pi then drops
  its own instruction to search with `rg` and `find` in the shell. In the default mode that line stays and competes with
  FFF's tools. Set `enableHomeDirScanning` to `false`.
- **Conflicts:** none found by name. `pi-lens` handles definitions and code structure. Check that `pi-polish` still styles
  the tools properly.
- **Subagents:** they keep Pi's own search unless FFF is added to `defaultExtensions`.
- **Wrong results:** a search limited to one path can return matches from elsewhere
  ([#830](https://github.com/dmtrKovalenko/fff/issues/830), [#1036](https://github.com/dmtrKovalenko/fff/issues/1036)),
  and searching an ignored folder like `node_modules` can say "No matches found"
  ([#714](https://github.com/dmtrKovalenko/fff/issues/714)).
- **Other downsides:** searching outside the project can block Pi for about 20 seconds
  ([#843](https://github.com/dmtrKovalenko/fff/issues/843)), startup waits for indexing, and it adds about 1,000 tokens to
  every request. Plain `rg` is already instant in projects this size.
- **Only the picker:** FFF has no setting for that, so its three tools would have to be turned off separately.
- **To test it:** run the same search tasks with and without it. Compare which tools Pi picks, whether the answers are
  right, and the time and tokens. Check whether those issues still happen.

## Turned down

Don't suggest these again unless something about them changes.

- **Not needed:** checkpoints and rewind, goal loops, side chats (`pi-btw`), feedback.
- **Memory packages:** auto memory is off, and lasting notes go in `AGENTS.md`. That covers `pi-hermes-memory`,
  `pi-project-memory`, `@cortexkit/pi-magic-context`, `@narumitw/pi-recall`, and similar ones.
- **Looking at work:** plannotator, `pi-slopchop`, `pi-diff-review`, `@lyrumu/pi-diff`, `pi-anycopy`, `pi-stereo-view`,
  `pi-thinking-steps`.
- **Input:** `@nicknisi/pi-stash`, `@light4/pi-prompt-history`, `@nicknisi/pi-composer`.
- **Inline skills:** `@tifan/pi-inline-skills` doesn't load a skill if Pi is working, or if it was used before a
  compaction. `pi-skillful` has no suggestions, pastes the whole skill into the sentence, and reports installs to its
  author. `@butcool/pi-inline-skills` has no English README. `pi-multi-skills` works, but asking for several skills in plain words does too: Pi loaded both in 5 of 5 tests.
- **Sessions:** Deja (`pi-deja`), `pi-session-insights`, `@nicknisi/pi-handoff`, `@ogulcancelik/pi-session-recall`,
  `pi-sessions`, `pi-session-switch`, `pi-move-session`.
- **Compaction:** `vcc-hybrid`, `pi-posthorse`, `pi-cached-compaction`, `@indexyz/pi-idle-compression`. Each does what
  our own already does, or compacts sessions too early. `@sting8k/pi-vcc` is instant and free, but its summaries lose
  older decisions, reasons, and findings, so `pi-compress` replaced it.
- **Notifications and sleep:** `pi-caffeinate`, `@sherif-fanous/pi-notification-center`. `@tmustier/pi-tab-status` replaces
  the session name in the tab title, which our notifications use too.
- **Recaps:** `@tmustier/pi-session-recap`. After a compaction, it keeps describing the old task
  ([#149](https://github.com/tmustier/pi-extensions/issues/149)), so we replaced it.
  `@nicknisi/pi-recap` writes more than we want and cuts long lines off. We use `pi-away`.
- **Questions:** `@nicknisi/pi-answer`, because `rpiv-ask-user-question` does the job with options to pick from. Pi tended to
  write its questions in the reply instead, so its global `AGENTS.md` now tells it to use the dialog.
  `@nicknisi/pi-ask-user-question` lets Pi decide by itself after 5 minutes.
- **Usage and analytics:** `@narumitw/pi-analytics`, `@tmustier/pi-usage-extension`. `pi-plan-limits` already has
  `/usage` and `/plan-limits`, and the saved sessions have the rest.
- **Undo:** `pi-rewind`, `pi-checkpoints`, `pi-vet`, `pi-workspace-history`. The last one was the best of them.
- **An `/init` prompt of our own:** Pi can be asked in plain words, and the global `AGENTS.md` already tells it to create an
  `AGENTS.md` when something is worth saving.
- **Other:** `pi-agent-browser-native`, and the `notices.cacheMisses` setting.

## How to go through a category

- Start with every package in the category that had a release in the last 3 months.
- **Drop a package** with no real README, no English README, no public repo, or a first release less than 2 weeks ago.
  Drop deprecated and archived ones too. The number of releases doesn't matter.
- **Show the best ones in a table:** package (linked), what it adds, stars, weekly downloads, last release, downsides. Put
  a `*` on stars that belong to a repo with several packages.
- Mention a built-in Pi setting when it does the same job. Then recommend something, even if that's nothing.
- Check this file first. Say so if a package was already turned down.
- Nothing gets installed until it's picked, and the next category waits until this one is finished.

The sorted package list and the scripts that filter it are in `~/.cache/pi-packages`, outside the repo. The sorting is
rough, so a few packages are in the wrong category.

## Categories

| #   | Category                               | Result                                                                                                                                                                                                     |
| --- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Footers and status lines               | Kept our own footer. Added `@narumitw/pi-github-pr`                                                                                                                                                        |
| 2   | Tool output display and diffs          | Nothing. `pi-polish` covers it                                                                                                                                                                             |
| 3   | Themes, spinners, and mascots          | Added `@sherif-fanous/pi-catppuccin` and `@nicknisi/pi-pin-last-prompt`. Turned on `quietStartup` and terminal progress                                                                                    |
| 4   | Markdown, math, and diagrams           | Added `visual-explainer`, only its commands                                                                                                                                                                |
| 5   | Usage, cost, context, and speed meters | Nothing. `pi-plan-limits` and `pi-context-view` cover it                                                                                                                                                   |
| 6   | Notifications and sleep                | Nothing. `notify.ts` covers it                                                                                                                                                                             |
| 7   | Prompt editor and input                | Added `@pi-kaush/pi-double-paste`                                                                                                                                                                          |
| 8   | Prompt templates and prompt management | Nothing                                                                                                                                                                                                    |
| 9   | Questions and decision dialogs         | Nothing. `rpiv-ask-user-question` covers it                                                                                                                                                                |
| 10  | Side chats                             | Skipped                                                                                                                                                                                                    |
| 11  | Voice and speech                       | Kept Pi Voice. Wrote `dictation.ts` to clean up what it hears                                                                                                                                              |
| 12  | Skill managers and inline skills       | Nothing. Asking for several skills in plain words works                                                                                                                                                    |
| 13  | Session names, search, and history     | Nothing. `/resume` and `pi-session-name` cover it                                                                                                                                                          |
| 14  | Undo, checkpoints, and rewind          | Added `@patrick-lindemann/pi-abort-edit`                                                                                                                                                                   |
| 15  | Memory                                 | Nothing. `AGENTS.md` covers it. Led to the learn idea above                                                                                                                                                |
| 16  | Compaction                             | Replaced `pi-vcc` with `pi-compress`                                                                                                                                                                       |
| 17  | Context trimming and token saving      | Nothing                                                                                                                                                                                                    |
| 18  | Subagents                              | Kept `pi-subagents`                                                                                                                                                                                        |
| 19  | Workflows and multi-agent teams        | Nothing new. Turned on the workflows built into `pi-subagents`                                                                                                                                             |
| 20  | Goal and autonomous loops              | Nothing                                                                                                                                                                                                    |
| 21  | Agent-to-agent messaging               | Nothing                                                                                                                                                                                                    |
| 22  | Second opinions and advisors           | Nothing. Also turned down the `oracle` agent in `pi-subagents`                                                                                                                                             |
| 23  | Scheduling and reminders               | Nothing                                                                                                                                                                                                    |
| 24  | Background commands and processes      | Kept `pi-background`                                                                                                                                                                                       |
| 25  | Error recovery and retries             | Nothing. Pi retries failed requests by itself                                                                                                                                                              |
| 26  | Planning and spec-driven development   | Nothing. Superpowers covers it                                                                                                                                                                             |
| 27  | Todo and task lists                    | Kept `pi-tasklist`                                                                                                                                                                                         |
| 28  | Code review                            | Nothing new. Turned on `/parallel-review` from `pi-subagents` to try it. If it misses too much, turn it off                                                                                                |
| 29  | Git, GitHub, and pull requests         | Nothing. `gh`, our own skills, and the footer cover it                                                                                                                                                     |
| 30  | Linting, type checks, tests, and evals | Kept `pi-lens`                                                                                                                                                                                             |
| 31  | Code search and navigation             | Nothing. FFF only if the need comes up                                                                                                                                                                     |
| 32  | File reading and editing tools         | Nothing. Pi's own edits rarely fail                                                                                                                                                                        |
| 33  | Library docs                           | Nothing. `node_modules` and `pi-web-access` cover it                                                                                                                                                       |
| 34  | Skills and skill packs                 | Nothing now, two skills to come back to. superpowers is installed                                                                                                                                          |
| 35  | Editor and IDE integration             | Nothing. In Zed's agent panel, Cmd+> sends the selection to Pi                                                                                                                                             |
| 36  | Terminal multiplexers                  | Nothing. We don't use a multiplexer. Most of these need Herdr                                                                                                                                              |
| 37  | Web search and page fetching           | Kept `pi-web-access`                                                                                                                                                                                       |
| 38  | Browser automation                     | Added `agent-browser`, a CLI and a skill. `playwright-cli` is the fallback                                                                                                                                 |
| 39  | Computer, phone, and device control    | Nothing. `agent-desktop` only if the need comes up                                                                                                                                                         |
| 40  | Images, video, and media               | Nothing. Pi shows images and Mermaid itself, and `pi-web-access` covers video                                                                                                                              |
| 41  | Office files, PDFs, and data           | Nothing. Pi already reads PDFs and simple Word and Excel files. `bun-docx` is the one to try for editing Word files                                                                                        |
| 42  | Work apps and business tools           | Nothing, including an Obsidian skill of our own. Linear works through MCP, and GitHub through `gh`                                                                                                         |
| 43  | MCP and codemode                       | Nothing. Pi's own MCP support is enough. `pi-mcp-adapter` starts servers only when they're used, so look again if we add more local ones                                                                   |
| 44  | Permissions and command safety         | Installed `cc-safety-net`, for Pi, its subagents, and `bg_run`. It blocks fixed patterns without asking. `pi-automode` is the closest to Claude Code's auto mode, but makes a model call for most commands |
| 45  | Sandboxes, remote machines, and cloud  | Nothing. For code we don't trust, run all of Pi in Docker, as its docs explain. `@99percentpeople/pi-ssh-remote` is the one to try for working on another machine                                          |
| 46  | Secrets and security scanning          | Nothing. `cc-safety-net` blocks secret files, but not secrets in output, like from `env`. `@spences10/pi-redact` is the one to try for that, but it masks our own `!` commands too                         |
| 47  | Other model providers                  | Nothing. Pi has about 35 providers built in, and already offers OpenAI and Google models through our API keys.                                                                                             |
| 48  | Model switching and routing            | Nothing. Set `enabledModels` instead, which limits `/model` and `Ctrl+P` to four Claude models. Every session so far has used Claude Opus, so there's nothing to route                                     |
| 49  | Login, accounts, and Anthropic auth    | Kept `pi-anthropic-auth`. Turned down testing `pi-claude-bridge`, which goes through Claude Code's own login but has open issues with `tool_search` and with extensions that add messages                  |
| 50  | Web and desktop interfaces             | Nothing. Come back to reaching sessions from another device, see the section on that above                                                                                                                 |
| 51  | Chat apps and phone control            | Nothing now. `pi-mobile` and `@ygncode/pi-web` to look at, see the section on sessions from another device                                                                                                 |
| 52  | Claude Code compatibility              | Nothing. Our Claude Code plugins, skills, and prompts already have their own versions in Pi, and we have no hooks                                                                                          |
| 53  | Setup bundles and package managers     | Nothing. This repo and tsinfra already set up, link, and update everything                                                                                                                                 |
| 54  | Tracing and telemetry                  | Nothing. The saved sessions already have the numbers. Most of these send sessions to a monitoring service                                                                                                  |
| 55  | Building blocks for extension authors  | Nothing. Pi's docs and examples cover our three small extensions. Turned down `pi-acp`, which makes Pi a normal chat in Zed's agent panel, because our footer and dictation are built for the terminal     |
| 56  | Parts of another app or suite          | Nothing. Turned down `@dietrichgebert/ponytail`, whose shortest-diff rule conflicts with our `AGENTS.md`, and running `!` commands in fish                                                                 |
| 57  | Unsorted                               | Nothing. Mostly tiny packages or links to one service                                                                                                                                                      |
