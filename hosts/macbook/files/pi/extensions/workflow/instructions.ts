import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent"

/** Finds the file behind a name in a stage's `use`. */
export const findInstructionsPath = (name: string, commands: SlashCommandInfo[]): string | undefined => {
  const isPrompt = name.startsWith("/")
  const source = isPrompt ? "prompt" : "skill"
  const commandName = isPrompt ? name.slice(1) : `skill:${name}`
  const command = commands.find((candidate) => candidate.source === source && candidate.name === commandName)
  return command?.sourceInfo.path
}
