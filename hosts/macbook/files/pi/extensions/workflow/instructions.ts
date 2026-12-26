import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent"

/** A skill or prompt for a stage to follow. */
export interface Instructions {
  /** The name as it's written in the config, so a prompt starts with a slash. */
  name: string
  args: string
  path: string | undefined
}

const WHITESPACE = /\s+/v

export const findInstructions = (use: string, commands: SlashCommandInfo[]): Instructions => {
  const [name = "", ...args] = use.trim().split(WHITESPACE)
  const isPrompt = name.startsWith("/")
  const source = isPrompt ? "prompt" : "skill"
  const commandName = isPrompt ? name.slice(1) : `skill:${name}`
  const command = commands.find((candidate) => candidate.source === source && candidate.name === commandName)
  return { name, args: args.join(" "), path: command?.sourceInfo.path }
}
