## Come back to: skills

Go through skills on their own, separately from the packages. Add the picks through `piSkills` in `hosts/macbook.ts`.

- [`mattpocock/skills`](https://github.com/mattpocock/skills) has about 40 engineering skills, to pick from one by one.
  `retro` is close to our own `/learn`, and `improve-codebase-architecture` looks for structure problems. Check which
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
- [`pi-review-loop`](https://github.com/nicobailon/pi-review-loop): Pi reviews its own work in the current session, again and
  again, until it finds nothing more. Its last release was in April.
- Claude Code's `/code-review` is the one to compare them against.

## Come back to: sessions from another device

Find a way to open or resume the Pi sessions running on the MacBook from another device.

- Tailscale is already on the MacBook, so nothing needs to be open to the internet.
- Look at [`pi-mobile`](https://www.npmjs.com/package/pi-mobile), which opens running terminal sessions on a phone, and
  [`@ygncode/pi-web`](https://www.npmjs.com/package/@ygncode/pi-web), which continues sessions in any browser. Both work
  over Tailscale. We'd rather not use `tmux`.
- [Pi GPUI](https://github.com/bytesbay/pi-gpui) was the best desktop app in category 50, if a window ever sounds better than
  the terminal. It runs the installed Pi with the same sessions.
