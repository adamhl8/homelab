# Pi packages

Going through the Pi package list one category at a time to see what's worth adding, started in December 2026. This
records what was decided and why, so nothing gets suggested twice. What's installed is in
`hosts/macbook/files/pi/settings.json`, and how it's set up is in `AGENTS.md`.

**Next up:** every category is done. What's left is the list below, the ideas, and sessions from another device.

## Come back to these

Saved while going through the categories. None of these are installed.

| Package                                                                                      | What it's for                                                                                                                                                    | Check first                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`pi-multi-skills`](https://www.npmjs.com/package/pi-multi-skills)                           | Use several skills anywhere in a prompt, like `$typescript` and `$arktype`. Pi only loads one, at the very start                                                 | Few people use it (10 stars). Only its code has been read, so test it live                                                                                                                                                                              |
| [`@nicknisi/pi-pin-last-prompt`](https://www.npmjs.com/package/@nicknisi/pi-pin-last-prompt) | Pins the prompt you're reading under to the top when you scroll up, like Claude Code                                                                             | It relies on Pi internals                                                                                                                                                                                                                               |
| [`@tmustier/pi-tab-status`](https://www.npmjs.com/package/@tmustier/pi-tab-status)           | Marks each terminal tab as running, done, or stuck                                                                                                               | Whether it fights with `pi-session-name` over the tab title, or with `notify.ts`                                                                                                                                                                        |
| [`pi-open-artifacts`](https://www.npmjs.com/package/pi-open-artifacts)                       | Local web pages, slides, and dashboards made by Pi, with comments that go back to it. Starred on GitHub                                                          | It was 16 days old in December, runs a background program, and adds to every system prompt                                                                                                                                                              |
| [`visual-explainer`](https://www.npmjs.com/package/visual-explainer)                         | A skill for polished HTML explanations                                                                                                                           | It adds several commands                                                                                                                                                                                                                                |
| [`pi-workspace-history`](https://www.npmjs.com/package/pi-workspace-history)                 | `/undo` and `/redo` for files and conversation together. Snapshots the whole folder with Git every turn, in its own repo outside the project                     | Only its code has been read, so test it live. Ignored files, `.env`, `dist`, and `build` aren't covered. Picked over `pi-rewind`, which goes by tool name to decide when to snapshot                                                                    |
| [`@ff-labs/pi-fff`](https://www.npmjs.com/package/@ff-labs/pi-fff)                           | FFF's file and text search: forgives typos and ranks the files you use most first, for Pi's searches and the `@` file picker                                     | See the FFF notes below                                                                                                                                                                                                                                 |
| [`mattpocock/skills`](https://github.com/mattpocock/skills)                                  | About 40 engineering skills, to pick from one by one. `retro` is close to the learn idea below, and `improve-codebase-architecture` looks for structure problems | Which other skills each one needs, and whether it overlaps with superpowers. Add the picks through `piSkills`                                                                                                                                           |
| [`impeccable`](https://github.com/pbakaus/impeccable)                                        | Design critique, audits, and polish for web pages                                                                                                                | It downloads its own program, and overlaps with `frontend-design`. Compare installing it through `piSkills` with the npm package, `@herbertgao/pi-impeccable`                                                                                           |
| [`agent-desktop`](https://github.com/vercel-labs/agent-desktop)                              | `agent-browser`'s sibling for Mac apps: lets Pi read, click, and type in them. Add it the same way, through `bunGlobals` and `piSkills`                          | Whether we need it, because AppleScript has covered everything so far. Pi has no permission prompts, so it could act in any open app. Try its open Mac bugs, like [typing into browser fields](https://github.com/vercel-labs/agent-desktop/issues/953) |
| [`@narumitw/pi-analytics`](https://www.npmjs.com/package/@narumitw/pi-analytics)             | An `/analytics` page of which models, skills, and tools get used and how often they fail. Stays on the Mac                                                       | How it compares with `@tmustier/pi-usage-extension` below. It can be slow to open with a long history                                                                                                                                                   |

**FFF notes**, from reading version 0.12.1 and its open issues. It hasn't been run yet.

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
- **To test it:** run the same search tasks with and without it. Compare which tools Pi picks, whether the answers are
  right, and the time and tokens. Check whether those issues still happen.

**Not decided:**

- [`@tmustier/pi-usage-extension`](https://www.npmjs.com/package/@tmustier/pi-usage-extension) (category 5): a bigger
  usage dashboard, suggested as a maybe. It also uses `/usage`, so its command would need renaming.
- A `/init` prompt file of our own, because Pi has nothing built in that writes a project's first `AGENTS.md`.

## Ideas to build ourselves

**Learn:** save what a session taught to `AGENTS.md` before it's lost. Nothing is built yet.

1. A `/learn` prompt that looks back over the session and writes lasting decisions, conventions, and gotchas to the
   project's `AGENTS.md`.
2. Run it by itself before every compaction, both automatic and `/compact`.
3. Many sessions never compact, so also add a line to Pi's global `AGENTS.md` that tells it to suggest `/learn` when the
   task looks done.

Notes for building it:

- Pi's `session_before_compact` event fires before every kind of compaction and waits for the extension. `pi-vcc` uses it
  to write the summary, so ours must not return one.
- Compaction doesn't delete anything from the session file, so learning could also run just after it, without holding it
  up.
- It could make its own model call, like `dictation.ts` does, so it doesn't add to a context that's already full.
- Decide whether it writes to `AGENTS.md` directly or shows the change first.
- Pi's global `AGENTS.md` already says to save lasting decisions during the work. This catches what that misses.
- [`@mblarsen/pi-idle-learn`](https://www.npmjs.com/package/@mblarsen/pi-idle-learn) is the closest package to borrow
  from. It reviews a session after 10 idle minutes and suggests `AGENTS.md` changes as a diff.
- [`compact-adviser`](https://www.npmjs.com/package/compact-adviser) judges when a task looks finished, which could help
  decide when to suggest `/learn`. It sends the session to an outside service, so only borrow the approach.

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
- **Permissions:** `cc-safety-net` blocks dangerous commands and secret files. Permission prompts are set aside for now.
- **Hold-to-talk:** set aside. Pi Voice's developers say live transcription is coming.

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
  author. `@butcool/pi-inline-skills` has no English README.
- **Sessions:** Deja (`pi-deja`), `pi-session-insights`, `@nicknisi/pi-handoff`, `@ogulcancelik/pi-session-recall`,
  `pi-sessions`, `pi-session-switch`, `pi-move-session`.
- **Compaction:** `vcc-hybrid`, `pi-posthorse`, `pi-cached-compaction`, `@indexyz/pi-idle-compression`. Each does what
  `pi-vcc` already does, or compacts sessions too early.
- **Notifications and sleep:** `pi-caffeinate`, `@sherif-fanous/pi-notification-center`.
- **Undo:** `pi-rewind`, `pi-checkpoints`, `pi-vet`.
- **Other:** `@nicknisi/pi-answer`, `pi-agent-browser-native`, and the `notices.cacheMisses` setting.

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
| 3   | Themes, spinners, and mascots          | Added `@sherif-fanous/pi-catppuccin`. Turned on `quietStartup` and terminal progress                                                                                                                       |
| 4   | Markdown, math, and diagrams           | Nothing now, two to come back to                                                                                                                                                                           |
| 5   | Usage, cost, context, and speed meters | Nothing. `pi-plan-limits` and `pi-context-view` cover it                                                                                                                                                   |
| 6   | Notifications and sleep                | Nothing now, one to come back to                                                                                                                                                                           |
| 7   | Prompt editor and input                | Added `@pi-kaush/pi-double-paste`                                                                                                                                                                          |
| 8   | Prompt templates and prompt management | Nothing                                                                                                                                                                                                    |
| 9   | Questions and decision dialogs         | Nothing. `rpiv-ask-user-question` covers it                                                                                                                                                                |
| 10  | Side chats                             | Skipped                                                                                                                                                                                                    |
| 11  | Voice and speech                       | Kept Pi Voice. Wrote `dictation.ts` to clean up what it hears                                                                                                                                              |
| 12  | Skill managers and inline skills       | Nothing now, one to come back to                                                                                                                                                                           |
| 13  | Session names, search, and history     | Nothing. `/resume` and `pi-session-name` cover it                                                                                                                                                          |
| 14  | Undo, checkpoints, and rewind          | Added `@patrick-lindemann/pi-abort-edit`. One to come back to                                                                                                                                              |
| 15  | Memory                                 | Nothing. `AGENTS.md` covers it. Led to the learn idea above                                                                                                                                                |
| 16  | Compaction                             | Nothing. Kept `pi-vcc`                                                                                                                                                                                     |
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
| 31  | Code search and navigation             | Nothing now, `@ff-labs/pi-fff` to come back to                                                                                                                                                             |
| 32  | File reading and editing tools         | Nothing. Pi's own edits rarely fail                                                                                                                                                                        |
| 33  | Library docs                           | Nothing. `node_modules` and `pi-web-access` cover it                                                                                                                                                       |
| 34  | Skills and skill packs                 | Nothing now, two to come back to. superpowers is installed                                                                                                                                                 |
| 35  | Editor and IDE integration             | Nothing. In Zed's agent panel, Cmd+> sends the selection to Pi                                                                                                                                             |
| 36  | Terminal multiplexers                  | Nothing. We don't use a multiplexer. Most of these need Herdr                                                                                                                                              |
| 37  | Web search and page fetching           | Kept `pi-web-access`                                                                                                                                                                                       |
| 38  | Browser automation                     | Added `agent-browser`, a CLI and a skill. `playwright-cli` is the fallback                                                                                                                                 |
| 39  | Computer, phone, and device control    | Nothing now, `agent-desktop` to come back to                                                                                                                                                               |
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
| 54  | Tracing and telemetry                  | Nothing now, `@narumitw/pi-analytics` on the maybe list. Most of the rest send sessions to a monitoring service                                                                                            |
| 55  | Building blocks for extension authors  | Nothing. Pi's docs and examples cover our three small extensions. Turned down `pi-acp`, which makes Pi a normal chat in Zed's agent panel, because our footer and dictation are built for the terminal     |
| 56  | Parts of another app or suite          | Nothing. Turned down `@dietrichgebert/ponytail`, whose shortest-diff rule conflicts with our `AGENTS.md`, and running `!` commands in fish                                                                 |
| 57  | Unsorted                               | Nothing. Mostly tiny packages or links to one service                                                                                                                                                      |
