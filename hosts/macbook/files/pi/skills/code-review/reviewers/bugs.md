# Bugs in the new code

Read every changed line and the function it's in. Ask what input, state, or timing would make it wrong. Look for:

- wrong conditions, missing values, a missing `await`, or the wrong variable
- known pitfalls of the language or framework
- errors that are swallowed, or hidden behind a fallback
- security problems, like untrusted input in a command, query, or path, exposed secrets, or a missing permission check
