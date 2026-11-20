# Cleanup todo

Cleanup after two releases:

- **tsinfra, the release after 0.10.0.** A global `tsinfra` now starts the project's copy from `node_modules`, so a
  plain `tsinfra plan macbook` runs the version in `bun.lock`. The `plan` and `apply` tasks in `bask.ts` only existed
  to run that copy, so they can go.
- **bask 0.8.0, already installed.** `sh` now runs each command in `/bin/sh` with the terminal's stdin, stdout, and
  stderr, so interactive commands work through plain `sh`.

Do the tsinfra steps first, because they remove most of what the bask step would change.

## tsinfra

1. **Bump `tsinfra` in `package.json`.** The global copy hands off through the `tsinfra/cli` export, which 0.10.0
   doesn't have. A project copy without it fails with "the project's copy of tsinfra has no 'tsinfra/cli' export".
2. **Install tsinfra globally from `hosts/macbook.ts`.** Add `"tsinfra"` to the `bunGlobals` call, next to
   `@adamhl8/bask`, then run `bunx tsinfra apply macbook` once to install it. `~/.bun/bin` is already on the `PATH`
   in `hosts/files/config.fish`.
3. **Remove the `plan` and `apply` tasks from `bask.ts`,** along with `runTsinfra` and the `TSINFRA` constant.
   Running tsinfra directly also keeps the drift exit code: `tsinfra plan` exits 2 itself, with no `process.exit`
   workaround and no `error: task 'plan' failed with exit code 2`.
4. **Replace `bask plan` and `bask apply` with `tsinfra plan` and `tsinfra apply`** in:
   - `README.md`: the `plan`/`apply` example block, the "run `bask plan macbook` before every `bask apply macbook`"
     paragraph, and the brew cleanup paragraph.
   - `tv/build.ts`: the "run `bask apply macbook`" error message.
   - `todo.md`: the `incus delete jellyfin && tofu apply && bask apply jellyfin` command.
5. **Use `bunx tsinfra apply macbook` in the bootstrap command,** in `bootstrap.sh` and the README's copy of it. A
   fresh Mac has no global tsinfra until that first apply installs it, and `bunx` runs the project's copy from
   `node_modules`.
6. **Leave the historical notes alone,** like the 2026-11-19 VM run in `todo.md` and `macbook-audit.md`.

## bask

1. **Replace `runInteractive` in `bask.ts` with `sh`.** It exists because `sh` used to pipe a command's output. With
   `plan` and `apply` gone, only `vmTest` uses it, and it becomes
   ``sh`bun ${path.join(import.meta.dir, "vm/recovery-test.ts")}` ``, which also brings back bask's echo of the
   command. Check that `bask vm-test` still runs interactively, then remove `runInteractive` and its `process` import.
