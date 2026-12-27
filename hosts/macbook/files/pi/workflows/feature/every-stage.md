The plan is `plan.md` in the run's folder. It has the design, the pieces and sub-pieces, and every rundown. Keep it up to
date when something changes.

- A piece is one commit. It passes lint and tests, and makes sense by itself.
- A sub-piece is one review, with a diff that's easy to read. It doesn't have to pass lint until the end of its piece.

Moving through the stages:

- Ask me before you go to the next stage, and wait for my yes. Go on without asking only when a stage says to.
- Only I can skip a stage. When I skip the one you're on, set `skipped`.
- Go back whenever I ask. After reworking something, go through the stages after it again, because they covered the old
  version.
- When a piece or sub-piece turns out too big, suggest how to split it. Once I agree, change the plan and the run's
  stages.
- A change to work that's already committed goes into the current stage, or into a new piece when it needs a rundown.

Git:

- Inside a piece, commit a stage's changes before you leave it, with `--no-verify` and a message like `wip: 3a Build`.
  My yes to moving on covers this commit too. Never change an earlier WIP commit.
- Outside of a piece, make a normal commit once I say so.
- Commit only the files that belong to this work, and tell me about any others.
- To see what a piece changed, compare with its starting commit in `plan.md`. For a sub-piece, compare with the commit
  before its first WIP commit. Include untracked files. A plain `git diff` leaves out the WIP commits.

Reviews:

- Reviewers are `delegate` subagents with fresh context, because `reviewer` can't run commands. Give them the path of
  `plan.md` and what to compare with, and tell them not to change anything in the project.
- Check each finding yourself before you believe it.
- Show me the findings on code before you fix anything.

These stages take the place of these Superpowers skills, so don't use them: `writing-plans`, `executing-plans`,
`subagent-driven-development`, `requesting-code-review`, and `finishing-a-development-branch`.
