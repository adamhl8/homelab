## Come back to: skills

Go through skills on their own, separately from the packages. Add the picks through `piSkills` in `hosts/macbook/pi.ts`.

- [`mattpocock/skills`](https://github.com/mattpocock/skills) has about 40 engineering skills, to pick from one by one.
  `retro` is close to our own `/learn`, and `improve-codebase-architecture` looks for structure problems. Check which
  other skills each one needs.
- [`impeccable`](https://github.com/pbakaus/impeccable) critiques, audits, and polishes web pages, and works best on ones that
  already exist. It started out from `frontend-design`, so decide whether it replaces that skill. It downloads its own
  program, checks for updates every day, and adds files to each project. To try only its checker, run
  `npx impeccable detect <url>`. Compare `piSkills` with the npm package, `@herbertgao/pi-impeccable`.

## Come back to: sessions from another device

Find a way to open or resume the Pi sessions running on the MacBook from another device.

- Tailscale is already on the MacBook, so nothing needs to be open to the internet.
- Look at [`pi-mobile`](https://www.npmjs.com/package/pi-mobile), which opens running terminal sessions on a phone, and
  [`@ygncode/pi-web`](https://www.npmjs.com/package/@ygncode/pi-web), which continues sessions in any browser. Both work
  over Tailscale. We'd rather not use `tmux`.
- [Pi GPUI](https://github.com/bytesbay/pi-gpui) was the best desktop app in category 50, if a window ever sounds better than
  the terminal. It runs the installed Pi with the same sessions.
