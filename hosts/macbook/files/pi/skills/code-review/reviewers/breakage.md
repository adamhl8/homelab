# What it breaks

- For everything deleted or replaced, work out what it did or protected, and find where the new code still does that.
- Find everything that uses the changed code, and check that it still works. Include saved data, config, and other
  programs that read the same format.
- Look for other places that needed the same change.
- Look for comments and docs that are no longer true.
