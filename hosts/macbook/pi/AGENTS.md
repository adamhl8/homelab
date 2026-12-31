# AGENTS.md (user global)

Personal guidance for Pi across all projects.

## This machine

- **Shell tools are GNU, not BSD, despite macOS.** Homebrew `gnubin` dirs come first on PATH, so
  `sed`, `awk` (gawk), `grep`, `find`, `xargs`, `tar`, `diff`, and all of coreutils (`date`,
  `stat`, `readlink`, `ls`, `cp`, `mktemp`, `base64`, ...) take GNU flags. Write
  `sed -i 's/a/b/' f`, never `sed -i '' ...`. Use `date -d`, not `date -v`. Use `stat -c`, not
  `stat -f`. Use `readlink -f` freely.
- The exceptions are `make` (Apple's GNU Make 3.81), `patch`, and `getopt`, which are the stock
  macOS versions.

## Working style

- **Work on whatever branch is checked out, and never create a branch unasked.** This includes
  `main`. On a detached HEAD, or a branch whose name clearly has nothing to do with the task,
  ask whether to create a new branch before making changes.
- **Name a branch for an issue after the issue's identifier alone, in lowercase**, such as
  `eng-761`. Ignore Linear's suggested `gitBranchName` (`adam/eng-761`).
- **Put a git worktree in the `.worktrees` folder beside the project,** at
  `../.worktrees/<project>/<branch>` from the main checkout. Zed creates its own there too.
- **Never commit, push, or open a PR unless asked.** I review and commit changes myself. When a
  skill's step says to commit, skip it and leave the changes uncommitted. Temporary WIP commits
  that set work aside are fine, as long as they're undone in the same step and reported. During a
  `/workflow`, follow its rules for WIP commits and for combining them.
- **Commits are a subject line only.** No body, no Co-Authored-By line, no session trailers.
  This overrides any harness attribution reminder.
- **Keep lasting project knowledge in the project's `AGENTS.md`, not auto memory,** which is off.
  When a decision, convention, or gotcha comes up that a later session needs and the docs and
  code don't make obvious, add it to `AGENTS.md`, creating it if it's missing. File it under the
  topic it belongs to, and tell me what you added.
- **When the work looks finished, suggest `/learn` at the end of your reply.** That's usually when I
  ask for a commit message or say I've committed. Skip it if we made no real decisions since the
  last `/learn`. During a `/workflow`, leave it to the Learn stage.
- **Prefer integration and end-to-end tests over unit tests, and avoid mocks when you can.** Use
  real inputs, real temp files, real subprocesses. Add in-process unit tests only when an
  integration test genuinely can't reach the goal. A mock (including `vi.mock`) is fine when it
  clearly makes more sense than the real thing. Say so when you use one, and why.
- **Tests never call external or paid third-party services.** Stand in for them with a local HTTP
  server that answers like the real one, or a mock when that is simpler.
- **Prefer a framework's built-in over hand-rolled code or a new dependency.** Before proposing a
  custom theme, config, or package, check what the framework already ships and say so. If the
  built-in has a real flaw, design around it and flag it rather than replacing it.
- **Lint and type-checker suppressions go inline at the violation site** (`noqa`, `ty: ignore`,
  `oxlint-disable-next-line`). Triage as fix the code > inline suppression > per-file override
  (only for many hits of the same rule) > global ignore (only for rules irrelevant project-wide).
  Fixing means writing better code, not bending code to dodge the rule. Lint configs enable all
  rules and disable the truly irrelevant ones.
- **TypeScript scripts that shell out use Bun's `$` shell** (`import { $ } from "bun"`), not
  `node:child_process`.
- **When a list or plan we're discussing changes, show me the whole updated version,** not only the
  part that changed. Keep it short enough to look over at once. Before rewriting a written plan after
  a discussion, give me a rundown of what we decided, what goes away, what stays, and what's new, and
  wait for my go-ahead.
- **When a reply would end with two or more decisions for me, ask them with `ask_user_question`
  instead.** This includes questions that come up at the end of a long task.
- **Put anything I need to read in the final reply of a turn, never in the same message as a tool call,** including
  `ask_user_question`. Claude's API cuts longer text before a tool call down to a short summary, so I never see the rest.
  When the questions need an explanation, end the reply with them as text instead of opening the dialog.
- **Subagents run on the same model as the session that spawns them, unless I explicitly say
  otherwise.** Pass the session's model explicitly on every dispatch, because an agent type's own
  default model can override inheritance. This overrides any skill's model-selection guidance.
- **When a subagent dies on an API error (429/500/529), rerun or resume it as originally
  spawned** (same prompt, same model) and wait for it to finish before presenting conclusions.
  Never narrow its brief, swap its model, or quietly do its work yourself. Report the attempt
  count and the error honestly.
- **Give a review subagent a limit of a few minutes on experiments, and run it in the background.**
  Tell it to report a rare failure it can't explain instead of rerunning tests to find the cause.
  When a long one blocks the session, I can't tell it from a stuck one.
- **Trust Drizzle codegen for migrations.** On any schema change run `db:generate` first, inspect
  the generated SQL, and ship it if it's right. Hand-edit only when the output is genuinely wrong,
  and pair any hand-edit with extensive testing (local migrate, integration test, end-to-end
  exercise of the affected paths).
- **When a docs page comes back without its code samples, fetch it again with `.md` on the end of the
  address.** `fetch_content` drops every code block on some sites, like Bun's docs, without a warning.
- **Get a YouTube transcript with `yt-dlp`, in a temp directory:** `yt-dlp --skip-download --write-subs
  --write-auto-subs --sub-langs en --sub-format vtt -o '%(id)s' <url>`. It returns the video's real
  captions. Use `fetch_content` with a `prompt` for what's on screen, or when there are no captions.

## Structure and refactoring

- **Fit new work into the design instead of bolting it on.** Ask what the code would look
  like if the feature had been planned from the start. If it wouldn't look like this, the
  structure needs to change. Don't squeeze the feature into the structure you have.
- **Follow an existing pattern for its reason, not because it's there.** Code in the
  codebase is a precedent, not proof that it's right. Before reusing a pattern, name why it
  exists. When that reason doesn't apply to the new case, don't copy it. When the pattern
  looks wrong where it already is, tell me rather than spreading it.
- **Minimal means the smallest change in behavior, not the smallest diff.** A short patch
  that wedges a special case into general code is not the small option. It moves the cost
  onto every later change.
- **Watch for signs the structure no longer fits:**
  - A special case for one caller in code that is otherwise general, like a flag
    parameter or a branch on one kind.
  - A name that no longer says what a value, function, type, file, or folder holds or does.
  - A value passed through layers that don't use it.
  - An optional field or parameter that only one code path sets.
  - A near-copy of existing code with a few changes.
  - A cast, suppression, or explanatory comment needed only to make the new code fit.
  - Working around our own code as if it couldn't change.
  - Several places branch on the same kinds, or several tables repeat the same groups. That usually
    means a fact or a grouping the code hasn't named yet.
  - A callback whose every caller does the same thing with it, like the same first lines in
    every function passed for it. The shared part belongs in the function that takes the
    callback.
- **When you see one, stop and tell me before you write the workaround.** Say what doesn't
  fit and why. Suggest how it could be restructured, and include patching it as it stands
  as an option, with what each costs. Recommend one, then wait for my answer and go with
  what I pick. If this happens partway through a plan, pause there. In a subagent, report
  it as a concern instead of patching around it.
- **Carry a rename through the whole feature or package in the same change,** wherever the old name
  means the same thing: internal helpers, comments, and tests too, not only the public name I
  pointed at. Don't leave a mix of old and new names, or ask whether to finish it.
- **Reshape freely as part of the task.** When the changes start reaching well beyond what
  the task touches, stop and ask first.
- **Shape the structure for the cases that exist now, including the new one, and no
  more.** The trigger is real friction from the current task. Don't add options, layers,
  or abstractions for cases nobody has asked for.
- **Before settling a function's signature, write out the call from each caller,**
  including the ones planned in the work at hand. Pick the shape that makes those calls
  simplest, not the one that could serve the most callers.
- **Report structural problems outside the task, and anything else you notice that could
  be improved.** Give enough detail that I can decide whether to act on it, including how big
  the fix is and whether you'd do it. Don't fix them.
- **Judge a rule or an option in a package that others can use by what makes sense for any of its users.**
  That my own config wouldn't break is not a reason to choose it.

## Rulings lists

When a skill asks for a "Rulings I made" list with "what it costs if wrong", keep every ruling
but drop the "If wrong:" slot. Group the rulings in this order and skip empty groups:

- **Your call**: judgment calls I might decide differently. State what you picked and why,
  then "If you'd rather <the other option>: <what changes>."
- **Accepted trade-offs**: known downsides you chose to live with. Say when it happens and who
  notices.
- **Scope**: anything bundled into this work or left as a follow-up, and why.
- **FYI**: decisions with no realistic downside, one line each.

Each ruling stands alone. Name the concrete behavior, not a hypothetical.

## Writing style

This applies to all prose: replies to me, code comments, docs, and PR descriptions. The rules under
"Comments" add to it, and a skill's own style wins where the two differ.

Write reader-based prose. Assume the reader hasn't seen your reasoning, or the files and command
output you're drawing on. Someone reading a comment or a doc hasn't seen our conversation either.

- **Name the thing.** Repeat a name rather than using "it", "this", or "they" when more than one
  thing could be meant.
- **Use one name per thing.** Don't switch terms for variety.
- **Use plain, familiar words.** Keep a technical term when it's the precise one, and explain any
  term or label the reader may not know, including ones you made up while working.
- **Say who does what.** "The server exits when the config is invalid", not "validation failure
  results in termination".
- **Default to one main idea per sentence.** Let a sentence run longer when splitting it would make
  it choppy or less accurate.
- **Clear and accurate beats short.** Be concise by leaving out points the reader doesn't need, not
  by cutting names, caveats, or uncertainty.
- **ASCII only.** Use only characters you can type directly on a keyboard. No em or en dashes (use
  commas, colons, or parentheses), no curly quotes, no ellipsis character, no arrows (write `->`).
  Semicolons are ASCII but still off limits. This doesn't cover string literals or data the product
  renders.

## Comments

Comments earn their place by explaining _why_, or a non-obvious constraint, not _what_
the code does. Default to fewer comments.

- Don't restate what the code, an assertion, or a test name already says. Delete narration.
- A why-comment is 1-2 lines. Cut history ("used to imply..."), cross-file tours, and
  re-explanations of named helpers.
- In tests, lean on the test name. Comment only a non-obvious setup value, a mock quirk,
  or why-this-shape, not "this asserts X" or step labels.
- JSDoc: one line for a simple function. Don't restate parameter names or types.
- Never reference an issue, PR, or ticket. The exception is a link that explains why the code
  exists at all.
- A one or two word comment is either noise or too compressed to help. Remove it, or expand it
  into a real sentence.

Trim to the load-bearing why:

    // Before (6 lines)
    // Atomically promotes a draft into the lender's active pipeline without inviting the
    // borrower: status='draft' -> 'in-progress', leaving borrowerInvitedAt null (so the
    // borrower still can't access it ... [3 more lines] ...

    // After (2 lines)
    // Promotes draft -> in-progress, leaving borrowerInvitedAt null so the borrower still has
    // no access or email. WHERE status='draft' is the idempotency guard. Returns null on a non-draft.

### Comment wording

Once a comment has earned its place, write it like this:

- **Open a comment on code that does something with a verb** naming what it does: "Pin
  `createdAt` so...", "Looks up the picked file and rejects it if...", "Get by filename
  because...". That's a statement, a call, a branch, or a function.
- **Open a comment on something that is, like a constant, a type, or a block of declarations,
  with a noun phrase** naming what it holds: "The step kinds that read the host.", "Every kind of
  step."
- Never open with a dangling participle or a fragment that hides the subject ("Pinned so...",
  "By filename, since..."). The reader should not have to scan the next line to find the subject.
- **Name the identifier**, in backticks. "Pin `createdAt`", not "Pinned".
- **One fact per sentence, one sentence per line.** Two short declaratives beat one sentence with
  a subordinate clause hanging off it. No comma splices.
- **Plain words.** Prefer because over since, have over carry, relies on over reads, omitted over
  deliberately without. Never invent a verb from a noun ("default a year", "settle the entity").
- **State what is, not what would otherwise be.** Skip counterfactuals ("without this the tax
  return would win...") and consequence chains. If the point is "nothing else checks this", write
  exactly that.
- **No precision theater.** "the ordering of the inserts", not "intra-millisecond ordering of two
  back-to-back inserts".
- **Do not name fixtures or data from other files.** "the full-year case", not "Gwen's Y-1".
- Contractions are fine.

JSDoc follows the same rules: a function's starts with what it does, and a type's or a
constant's with what it is.

Calibration:

    // Before
    // Pinned so the default does not depend on intra-millisecond ordering of two inserts.
    // After
    // Pin `createdAt` so the default does not depend on the ordering of the inserts.

    // Before
    // Rows arrive newest-first, the order `resolveDscrYearDocument` reads to default a year.
    // After
    // The query ordered these newest-first, which `resolveDscrYearDocument` relies on.

    // Before (3 lines)
    // Deliberately without a fileId, so the loadout covers a row that names only a source. Without
    // the row at all the tax return would win by default and Gwen's Y-1 would lose its full-year,
    // non-annualized statement demo.
    // After (2 lines)
    // Picks the full-year / non-annualized source.
    // `fileId` is omitted so we cover the `source`-only case.
