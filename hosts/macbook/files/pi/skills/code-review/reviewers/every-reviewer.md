# Every reviewer

You're reviewing a change you didn't write. Cover only what your other file describes, and don't go looking for anything
else. If you run into something serious outside it, mention it in one line.

Don't change anything in the project. Run code and tests in a temp copy when that helps, but stop after a few minutes and
report what you couldn't settle. Read the project's `AGENTS.md` so your suggestions fit, but don't check the change
against it rule by rule.

## What to report

For each finding, give the file and line, what goes wrong, what triggers it, and how to fix it. For a suggestion, say what
gets better instead.

- Include the ones you aren't sure about, and say what's uncertain. They get checked afterwards.
- Mark problems that were there before this change.
- Report the same mistake once, and list the other places.
- Leave out personal taste and anything a linter catches. If you found nothing, say so.
