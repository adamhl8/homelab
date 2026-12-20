---
name: review-pr-findings
description: Use when asked to triage, review, or check the comments and findings on a GitHub pull request, including bot reviews from Copilot, Pullfrog, or similar. Takes a PR number.
argument-hint: "<PR number>"
---

# Review PR findings

Triage every finding on the PR I name, and decide whether each one is valid and actionable.
This is read-only.
Don't edit code, reply on GitHub, or resolve threads unless asked.

**REQUIRED BACKGROUND:** superpowers:receiving-code-review.
A reviewer's confidence is not evidence, and neither is two reviewers agreeing.

## 1. Gather

Findings live in three places, and `gh pr view --comments` shows only the first.
Run these from the repo, because `gh` fills `{owner}` and `{repo}` from it.

```bash
pr=<PR number>
gh pr view $pr --json title,headRefName,headRefOid,baseRefName
gh api --paginate "repos/{owner}/{repo}/issues/$pr/comments"   # conversation
gh api --paginate "repos/{owner}/{repo}/pulls/$pr/reviews"     # review bodies
gh api --paginate "repos/{owner}/{repo}/pulls/$pr/comments"    # inline, `in_reply_to_id` links replies
gh api graphql -F owner='{owner}' -F name='{repo}' -F pr=$pr -f query='
query($owner:String!,$name:String!,$pr:Int!){repository(owner:$owner,name:$name){pullRequest(number:$pr){
  reviewThreads(first:100){nodes{isResolved isOutdated path line comments(first:50){nodes{databaseId}}}}}}}'
```

Build one list of findings from that:

- Split each review body into its findings. Bots put headed sections and nitpick bullets there with no inline comment.
- Drop text that only indexes the inline comments, change summaries, and integration bots such as Linear linkbacks.
- Group inline comments into threads by `databaseId`. Read the replies, because a human may already have settled one.
- Skip resolved threads, and count them for the report.
- Merge duplicates into one finding with several sources.
- Note each review's `commit_id`.

## 2. Check what's on disk

Compare `git rev-parse HEAD` with `headRefOid`, and run `git status`.
Review the local code, not the commit the bot saw.

## 3. Review one finding at a time

Work through them in the reviewer's severity order. Finish one before starting the next.

1. Restate the claim in one sentence.
2. Open the cited code and follow the whole path the claim describes: callers, the server handler, the schema.
3. Confirm or refute the mechanism. Where it's cheap, prove it with an existing test, a scratch repro, or a grep of call sites. Say which you did.
4. Pick a verdict.

| Verdict             | Meaning                                              |
| ------------------- | ---------------------------------------------------- |
| Valid, actionable   | The defect is real and belongs in this PR.           |
| Valid, out of scope | Real, but pre-existing or belongs in another PR.     |
| Needs a decision    | Depends on product intent or a trade-off.            |
| Already fixed       | True of the reviewed commit, not of the local code.  |
| Invalid             | The claim is wrong. Say what the code actually does. |

## 4. Report

1. A table with: number, sources (linked), `file:line`, verdict, and a one-line reason.
2. For each actionable finding, a short note on the fix.
3. The "Needs a decision" findings, written as questions.
4. A count of skipped items (resolved threads, noise).

## Common mistakes

- Running only `gh pr view --comments`, which misses inline comments and review-body findings.
- Trusting a bot's "Findings: N" count. Findings in a review body aren't counted anywhere.
- Checking only the cited line when the claim is about a flow across files.
- Reading GraphQL `bodyText`, which drops collapsed `<details>` sections. Take comment text from the REST `body`.
- Reading thread replies from GraphQL `comments(first: N)`, which cuts off long threads. Use GraphQL only for thread state and get replies from the paginated REST inline comments.
