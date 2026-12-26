import { type } from "arktype"
import type { Result } from "ts-explicit-errors"

import { loadJson } from "#hosts/macbook/files/pi/extensions/shared/load-json.ts"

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
