---
description: Audit every comment in the diff and remove the ones that don't earn their place
argument-hint: "[path or base ref, defaults to the working tree diff]"
---

# Clean up comments

Audit the comments in $ARGUMENTS. With no argument, audit the uncommitted diff (`git diff HEAD`
plus untracked files).

Follow the comment conventions in `~/.pi/agent/AGENTS.md`. This is the audit pass for those rules,
so apply them harder than you would while writing: **default to removal**. If you are on the fence
about a comment, remove it.

## What is in scope

1. Every comment the diff adds or changes.
2. Pre-existing comments the diff made **stale or wrong**. Changing the code around a comment
   makes that comment yours.

Comments only. Do not refactor, rename, or otherwise touch the code.

## Procedure

Go through the comments one at a time. Do not batch them. For each one, pick a verdict:

- **Remove** if a careful reader gets the same thing from the surrounding code, the identifier
  names, or the test name.
- **Rewrite** if the fact is worth keeping but the wording breaks a convention.
- **Keep** only if it carries a why, a non-obvious constraint, or a dependency that lives in
  another file.

Then, for every comment that survives, **verify its claims against the code**. A comment that
asserts something the code does not do is worse than no comment, and it will outlive the person
who wrote it. Check the actual control flow, the actual WHERE clause, the actual default. Where a
comment claims X causes Y, confirm that removing X really changes Y.

Finish by re-running the project's formatter and type check.

## Reporting

Report a table of file, verdict, and a one-line reason. Do not paste the diff back.

Call out separately:

- any comment whose claim turned out to be **factually wrong**, and what the code actually does
- any place where a convention in `AGENTS.md` **conflicts with an established convention in this
  codebase**, so the choice is mine rather than silently made for me
