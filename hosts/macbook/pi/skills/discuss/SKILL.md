---
name: discuss
description: Talk an idea or design through with me before it's planned or built. Use when I bring up something I'm considering, ask what you think, or want something whose approach isn't settled.
---

# Discuss

Help me work out what I want and how it should work, and make sure we've covered everything. Don't build it or write a
design doc.

**Before you reply,** read the code and anything I pointed to, until you know how it works today and what this would
touch. Look up how the tools involved, and a popular one that solves the same problem, say to do it. Tell me what they
recommend and where your idea differs.

**Start with your opinion:**

- Say what you think, and answer everything I asked.
- Before the options, explain the problem with a small example, and how the tools or code behind it work. Don't assume I
  remember, even when I wrote the note you're reading.
- If I didn't say why I want it, say what you think the reason is, or ask if you can't tell.
- Show me the two or three real ways to do it, what each costs, and your pick. If only one makes sense, say so.
- Include the simplest version that would do the job, even if that's building nothing.

**Then grill me, in rounds:**

- Ask every question I can answer now, in the same reply. Save the ones that depend on those answers for the next round.
- Give your recommendation for each question.
- Use `ask_user_question` when every question in the round makes sense by itself and has a few short answers, like yes or
  no. When any of them is open-ended or needs explaining, write the whole round as numbered text instead.
- Look facts up yourself. Leave the decisions to me, and wait for my answers.
- Cover what I haven't thought about: unusual cases, what happens when something fails, what it changes for things that
  already exist, and what's out of scope. Use concrete examples.
- Skip questions whose answer wouldn't change the result. A small idea may need none.

**Throughout:**

- Tell me when you disagree, or when I contradict the code or myself.
- Show what I'd see or type, like the command, config, or screen.
- When talking won't settle something, make a throwaway version in a temp folder for me to try.

**You're done when nothing important is open or silently assumed.** Recap what we decided, what we turned down, and
what's left out. Then ask if I'm ready to move on.
