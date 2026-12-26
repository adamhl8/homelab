import { realpath } from "node:fs/promises"
import path from "node:path"

import { getAgentDir } from "@earendil-works/pi-coding-agent"
import { type } from "arktype"
import type { Result } from "ts-explicit-errors"
import { attempt, isErr } from "ts-explicit-errors"

import { loadJson } from "#hosts/macbook/files/pi/extensions/shared/load-data.ts"

/** A change to a skill or an `AGENTS.md`. Without `newText`, it only removes the old text. */
export type Suggestion = typeof suggestionSchema.infer

const suggestionSchema = type({
  "+": "reject",
  title: "string.nonblank",
  reason: "string.nonblank",
  file: "string.nonblank",
  section: "string.nonblank",
  oldTexts: "string.nonblank[]",
  "newText?": "string.nonblank",
}).narrow(({ oldTexts, newText }, ctx) => {
  if (oldTexts.length > 0 || newText !== undefined) return true
  return ctx.reject({ expected: "set when `oldTexts` is empty", relativePath: ["newText"] })
})

const suggestionsSchema = suggestionSchema.array()

export const loadSuggestions = async (suggestionsPath: string): Promise<Result<Suggestion[]>> =>
  loadJson(suggestionsPath, suggestionsSchema, "suggestions")

/** The suggestions that change the same file. */
export interface SuggestionGroup {
  name: string
  file: string
  suggestions: Suggestion[]
}

/** The kinds of files that suggestions change, in the order their groups are listed. */
const FILE_KINDS = ["global", "project", "skill"] as const

interface FileLabel {
  name: string
  kind: (typeof FILE_KINDS)[number]
}

/** Follows the links in a path. The end of the path doesn't have to exist, because a suggestion can create its file. */
const resolveLinks = async (file: string): Promise<string> => {
  const realFile = await attempt(async () => realpath(file))
  if (!isErr(realFile)) return realFile
  const parent = path.dirname(file)
  return parent === file ? file : path.join(await resolveLinks(parent), path.basename(file))
}

const toFileLabel = (realFile: string, globalFile: string, skillsDir: string): FileLabel => {
  if (realFile === globalFile) return { name: "Global AGENTS.md", kind: "global" }
  if (realFile.startsWith(`${skillsDir}${path.sep}`)) {
    const [skillName = ""] = path.relative(skillsDir, realFile).split(path.sep)
    return { name: `${skillName} skill`, kind: "skill" }
  }
  return { name: `Project ${path.basename(realFile)}`, kind: "project" }
}

/** Groups the suggestions by the file they change: the global `AGENTS.md`, then the project's, then each skill. */
export const groupSuggestions = async (suggestions: Suggestion[]): Promise<SuggestionGroup[]> => {
  // Compare real paths, because the global file and the skills are links into a repo that can be the project itself.
  const globalFile = await resolveLinks(path.join(getAgentDir(), "AGENTS.md"))
  const skillsDir = await resolveLinks(path.join(getAgentDir(), "skills"))
  const locatedSuggestions = await Promise.all(
    suggestions.map(async (suggestion) => ({ suggestion, realFile: await resolveLinks(suggestion.file) })),
  )

  const locatedByFile = Map.groupBy(locatedSuggestions, ({ realFile }) => realFile)
  const groups = Array.from(locatedByFile, ([realFile, located]) => {
    const { name, kind } = toFileLabel(realFile, globalFile, skillsDir)
    const file = located[0]?.suggestion.file ?? realFile
    return { name, kind, file, suggestions: located.map(({ suggestion }) => suggestion) }
  })
  return groups.toSorted((a, b) => FILE_KINDS.indexOf(a.kind) - FILE_KINDS.indexOf(b.kind))
}
