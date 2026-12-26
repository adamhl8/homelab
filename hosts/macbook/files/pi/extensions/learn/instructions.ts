import type { ExtensionContext } from "@earendil-works/pi-coding-agent"

import type { Suggestion } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"

/** The files and folders of one `/learn`. */
export interface LearnPaths {
  briefPath: string
  conversationPath: string
  suggestionsPath: string
  sessionFile: string | undefined
  projectDir: string
}

/** Builds the instructions for the subagent that looks back over the conversation. */
export const buildBrief = (paths: LearnPaths) => {
  const { conversationPath, suggestionsPath, sessionFile, projectDir } = paths
  const sessionNote = sessionFile
    ? `The full session, with tool output, is in \`${sessionFile}\`. It's huge, so search it and never read it whole.`
    : "The full session wasn't saved."

  return `# Look back over a session

A developer worked with a coding agent. Find the preferences behind the decisions they made, so they don't have to explain them again. You only suggest. Don't create or edit any files except the one for your suggestions, don't start subagents, and don't contact the supervisor. Decide for yourself when something is unclear.

## Read these first, all the way through

1. \`${conversationPath}\`: the conversation to look back over. Tool output is left out. To see what a change looked like, check the project's git history and diff. ${sessionNote}
2. \`~/.pi/agent/AGENTS.md\`: the developer's global instructions.
3. Every \`SKILL.md\` under \`~/.pi/agent/skills\`: the developer's own skills.
4. The \`AGENTS.md\` of the project in \`${projectDir}\`, if it has one.

## What to look for

Go through every message from the developer. Look for where they asked for something to be done differently, pushed back, corrected a name or a structure, or picked one option over another. When the same code was reworked several times, list every round first, with what it fixed and why, and treat each one as its own candidate.

For each one, ask which general rule would have led to the right result the first time. Suggest it only when all of these are true:

- The developer asked for it, agreed with it, or kept the change it came from. In someone else's project, the team's conventions don't count.
- It would change what an agent does in a later session. Leave out what a good agent does anyway, and one-off fixes like a single rename or the wording of a comment.
- The files above don't already say it. When a rule was there but wasn't followed, suggest a change only if its wording is the reason.

## Where each one goes

- **One of the developer's own skills:** how to do one kind of work in any project, like writing TypeScript.
- **The global \`AGENTS.md\`:** how the developer likes to work, whatever the language or project.
- **The project's \`AGENTS.md\`:** a decision, rule, or gotcha that only matters in this project and isn't written down yet.

Never suggest a change to any other skill, because updates overwrite those. For a skill or the global file, take out every detail of the project, so the rule makes sense to someone who never saw it.

These files load into later sessions, so every line has a cost. Reword, merge, or remove an existing rule when that works, and add a new one only when nothing there is close. Match the wording and format of the rules around it.

## What to write

Write every suggestion that passes to \`${suggestionsPath}\`, as a JSON list with the most useful first. Don't merge separate lessons into one, and don't pad the list. Each one is an object with exactly these fields:

- \`title\`: a few words that name it.
- \`reason\`: what happened, in one or two plain sentences, with the developer's own words when they help. The developer reads this without seeing anything else, so it has to stand alone.
- \`file\`: the full path of the file to change.
- \`section\`: the heading it goes under.
- \`oldTexts\`: the exact text of each rule it replaces or removes. Use an empty list for a new rule, and more than one to merge rules.
- \`newText\`: the exact new text. Leave it out to only remove a rule.

If nothing is worth saving, write an empty list. Check that the file parses with \`jq . ${suggestionsPath}\`, then reply with only "Done."
`
}

/** Builds the instructions for Pi itself, which stay out of sight. */
export const buildInstructions = (briefPath: string, model: ExtensionContext["model"]) => {
  const modelNote = model ? `, \`model: "${model.provider}/${model.id}"\`` : ""

  return `Run \`/learn\`: look back over this session for preferences worth saving. I pick what gets saved, so don't write anything before I answer.

1. Start one \`delegate\` subagent with \`async: false\`, \`context: "fresh"\`${modelNote}, and exactly this task: "Read ${briefPath} and do what it says." Wait for its report. If it fails for good, tell me and stop there.
2. I pick from the suggestions while the subagent's result comes in, so the result you get is what I picked. Do what it says. Don't suggest anything yourself, and don't ask me about the ones I turned down.
3. Write only what I picked, with the exact text. Then list what you changed, one line each. Don't commit.`
}

const PICKS_HEADING = "Suggestions from /learn"

/** Builds what Pi reads in place of the subagent's result once the checklist closes. */
export const buildPicksResult = (suggestions: Suggestion[], picks: Suggestion[], suggestionsPath: string) => {
  const turnedDownTitles = suggestions
    .filter((suggestion) => !picks.includes(suggestion))
    .map(({ title }) => `- ${title}`)
  return [
    PICKS_HEADING,
    ...(picks.length > 0 ? [`Picked, to write now:\n${JSON.stringify(picks, undefined, 2)}`] : []),
    ...(turnedDownTitles.length > 0 ? [`Turned down:\n${turnedDownTitles.join("\n")}`] : []),
    ...(picks.length === 0 ? ['Nothing was picked. Reply with only "Nothing saved."'] : []),
    `All of them are in \`${suggestionsPath}\`, in case I change my mind.`,
  ].join("\n\n")
}

export const isPicksResult = (text: string) => text.startsWith(PICKS_HEADING)

export const NO_SUGGESTIONS_RESULT = "Nothing was worth saving. Say so in one short line and stop."

/** Builds what Pi reads after the subagent's own result when its suggestions can't be read. */
export const buildFailureNote = (reason: string, canRetry: boolean) => {
  const nextStep = canRetry
    ? "Run the subagent once more with the same task and `async: false`."
    : "Tell me and stop. Don't run the subagent again."
  return `The suggestions couldn't be used: ${reason}. ${nextStep}`
}
