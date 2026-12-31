---
name: code-review
description: Review code changes with fresh subagents, for bugs, what the change breaks, simplicity, and whether it does its job. Use when asked to review code, a diff, a branch, commits, or a PR.
argument-hint: "[what to review, and what to compare it with]"
---

# Code review

**1. Work out what to review.**

- Review what I name. Otherwise, take the branch's commits and anything uncommitted, including new files. On the main
  branch, take only what's uncommitted.
- Find out what the change is for, from the plan, the issue, or what I asked for. Without any of those, use the commits
  and the code.

**2. Start the reviewers.** They're `delegate` subagents with fresh context, and their instructions are in `reviewers/`.

- When the change is easy to follow in one read, start one reviewer with all of the files.
- Otherwise, start four at once: `bugs.md`, `breakage.md`, `simplicity.md`, and `purpose.md`. When they're done, start one
  more with `whole-change.md` and the list of what they found.
- Give each one the paths of `every-reviewer.md` and its own file, the exact commands that show the change, and what the
  change is for. Don't repeat the instructions, and don't say what you think of the code.
- Tell me whether you used one reviewer or split it up.

**3. Check every finding yourself.** Open the code, and run it where that's quick. Merge findings about the same problem.

For a bug, or something missing from what the change is for, decide whether it's:

- **Confirmed:** you know what triggers it and what goes wrong.
- **Possible:** the problem is real, but you couldn't show that it happens. Say what would settle it.
- **Wrong:** something in the code rules it out.

For a suggestion, decide whether it's worth doing: the behavior stays the same, and the code really gets better.

You may have written this code, so don't reject a finding without a reason you can point to.

**4. Show me, and don't fix anything yet.** Number the findings, most important first, in these groups:

- confirmed bugs
- possible bugs
- suggestions worth doing
- problems that were there before this change
- what you rejected, with one line each on why

For a bug, say what goes wrong for someone using it, where it is, what triggers it, and how you'd fix it. For a
suggestion, say where it is, what gets better, and show the simpler version. Then tell me which ones you'd do, and wait
for me to pick. Don't pass over a confirmed bug only because it's unlikely. When the fix is small, recommend it, and
name any downside it has.
