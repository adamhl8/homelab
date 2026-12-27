---
name: debugging
description: Find the real cause of a problem and show me before fixing it. Use when something is broken, failing, slow, or doing something unexpected.
---

# Debugging

Find out what's really wrong before you change anything, and don't present a guess as the cause.

**Find the cause:**

1. **Reproduce it.** Find one command that shows the exact problem, not a similar one. If it only happens in one place,
   like CI, reproduce it under the same conditions. Then make it as small, fast, and reliable as you can.
2. **Look at what actually happened.** Read the whole error, the logs, and the real data. Check what changed recently, and
   compare with something similar that works.
3. **Test your ideas.** Think of several possible causes, then test the likeliest first, one at a time, in a way that
   could prove it wrong. Keep going back until you find the first thing that went wrong, not only where it showed up. If
   you change code to test an idea, undo it afterwards.

If you can't reproduce it, tell me what you tried and what you need from me, instead of guessing.

**Then stop and show me:** what's wrong, how you know, and how you'd fix it. Say which parts you've confirmed and which
you haven't. Wait for my go-ahead, even when the fix is small.

**Once I agree, fix it:**

1. **Fix the cause,** with a test that fails first. Don't hide the problem with a retry, a fallback, or an extra check.
   Look for the same mistake in other places, and tell me about any you find.
2. **Check the fix** with the command that reproduced the problem, then the project's tests. Remove anything you added for
   debugging.

**If the fix doesn't work,** undo it and go back to finding the cause. After a second one fails, question what they both
assumed.

This isn't for mistakes in code you're still writing. Fix those as you go.
