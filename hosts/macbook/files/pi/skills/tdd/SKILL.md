---
name: tdd
description: "Test-driven development: write a failing test, then the code that makes it pass. Use when adding a feature, fixing a bug, or changing what code does."
---

# Test-driven development

Write the tests first, watch them fail, then write the code that makes them pass. A test you've seen fail is one that
can catch the problem.

1. **Write the tests for one small part.** For a bug, reproduce it in a test.
2. **Run them.** They should fail because the behavior is missing, not because of a mistake in the test. If one already
   passes, find out why.
3. **Write only the code they need.**
4. **Run them again, then the project's other tests.** Don't loosen a test to make it pass. If the test itself was wrong,
   tell me.
5. **Clean up the code** while the tests still pass.

**A good test:**

- Checks behavior through the public interface, not how the code does it. If the code changes but the behavior doesn't,
  the test still passes.
- Reads like a specification. "A user can check out with a valid cart" says exactly what the code can do.
- Compares with a known value, not one worked out the same way the code does it.
- Uses the real thing where it can. A stand-in behaves like the real one, based on its docs or a real response.

**Don't force a test.** If it would be complex, slow, or flaky, look for a simpler way to test the same behavior. If there
isn't one, leave the test out and check the behavior another way. Then tell me what isn't tested, how you checked it, and
what could break without anyone noticing.

Config, docs, throwaway code, and refactors that existing tests cover don't need new tests.
