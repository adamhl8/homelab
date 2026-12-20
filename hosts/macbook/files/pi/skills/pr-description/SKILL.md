---
name: pr-description
description: Write a GitHub PR description body in my house style (terse, first person, one opening sentence or two, optional fenced explainer, flat past-tense bullet list). Use when asked to write, draft, or rewrite a PR description or PR body.
argument-hint: "[PR number, branch, base ref, or path. Defaults to the current branch against its base]"
---

# PR description

Write a GitHub PR description for the PR number, branch, base ref, or path I give, or for the
current branch against its base when I give none. Output only the Markdown body. Do not include a
title unless I ask for one.

## Gather the changes

Resolve the argument to a diff before writing anything:

- No argument: the current branch against its merge base with the default branch
  (`git diff $(git merge-base HEAD origin/main)...HEAD`, falling back to `master`). Include
  uncommitted changes if the branch has none.
- A PR number: `gh pr diff <n>` plus `gh pr view <n>` for the branch and existing body.
- A branch or ref: diff that ref against its merge base with the default branch.
- A path: the working tree diff scoped to that path.

Read the commit messages too. They often name the motivation.

Then **open the actual files** for every identifier, path, or UI location you plan to name.
Do not guess or paraphrase symbols from the diff hunks alone. If a name in a bullet is not in the
code, it is wrong.

## Structure

1. Open with 1-2 sentences stating what the PR does and why (the goal or motivation).
2. If the changes involve a domain concept, calculation, or non-obvious mental model, add a
   short explainer right after the opening. Put any formula, definition, or data shape in a
   fenced code block. Include this only when it genuinely aids understanding. Skip it for
   purely mechanical changes.
3. Then a flat bullet list of the concrete changes. No section headers. No "Summary",
   "Changes", "Testing", or similar.

## Scope

- Cover only the important, main changes. Do not enumerate every file or minor detail.
- Group related changes into a single bullet. A feature that spans several files is one
  bullet, not one bullet per file. Aim for a handful of bullets, not an exhaustive list.
- Concise over complete. Capture the main changes clearly rather than accounting for every
  change.

## Bullet rules

- Start each bullet with a past-tense verb: Added, Moved, Made, Removed, Fixed, Renamed.
- Name the key file paths, function or symbol names, and component names in `backticks`, but
  only the ones that matter. Do not list every touched identifier.
- Describe UI locations as breadcrumbs, e.g. `Credit analysis > DSCR`.
- When a bullet fixes a bug or changes behavior, explicitly state the old (wrong) behavior,
  e.g. "They previously disagreed."
- Give tests added and docs added their own bullet, one each. Do not break them out per file.

## Style

- No em dashes or en dashes as punctuation. Use commas, colons, periods, or parentheses.
  Plain hyphens inside compound words are fine.
- Write arrows as "->", never the arrow character.
- ASCII only in prose. No curly quotes, no ellipsis character.

## Tone

- Terse and factual. First person: "I pulled out...", "I moved...".
- No marketing language, no emoji, no filler. Assume a technical reader already familiar
  with the codebase.

## Shape to match

```markdown
I split DSCR out of the shared credit-analysis calculator so it can be edited on its own
tab without recomputing the rest of the analysis.

DSCR here is the annualized figure:

    DSCR = net operating income / (annual principal + annual interest)

- Moved the DSCR calculation from `computeCreditAnalysis` into `resolveDscr` in
  `lib/credit/dscr.ts` and gave it its own tab at `Credit analysis > DSCR`.
- Fixed the annualization for partial-year statements. It previously scaled by 12 regardless
  of the number of months covered.
- Removed the `dscrOverride` prop from `CreditAnalysisPanel`. Nothing set it anymore.
- Added tests for the partial-year and full-year cases.
```

Before returning, reread the draft against the rules above. Check the verbs, the dashes, and
that every backticked name exists in the code.
