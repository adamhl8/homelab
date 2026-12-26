---
description: Check the diff against the project's and my own conventions, and fix what breaks them
argument-hint: "[path or base ref, defaults to the working tree diff]"
---

# Check conventions

Check $ARGUMENTS. With no argument, check the uncommitted diff (`git diff HEAD` plus untracked files).

Read these again in full before you start, because the versions in your context may be old or shortened:

- the project's `AGENTS.md`
- `~/.pi/agent/AGENTS.md`
- for TypeScript, the `typescript` skill

Go through the changed files one at a time, and check each one against:

1. **The written conventions.** Name the rule when something breaks it.
2. **The code around it.** It should look like the rest of the project.
3. **The structure.** It should read as if it had been planned this way from the start. Look for the signs listed under
   "Structure and refactoring" in `~/.pi/agent/AGENTS.md`.

Fix what's clearly wrong, without changing what the code does. Leave comments alone, because `/cleanup-comments` covers
them. Ask me before a change that reaches well beyond the diff.

Finish by running the project's formatter, type check, and the tests for what you changed.

## Reporting

Report a table of file, what you changed, and the rule behind it. Do not paste the diff back.

Call out separately:

- anything you left for me to decide, with what you'd do
- any place where a written convention **conflicts with how this codebase already does it**
