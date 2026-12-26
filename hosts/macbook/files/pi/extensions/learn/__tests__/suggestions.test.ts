import { describe, expect, it } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import bun from "bun"
import { isErr, messageChain } from "ts-explicit-errors"

import { loadSuggestions } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"

const BASE = { title: "Title", reason: "What happened.", file: "/project/AGENTS.md", section: "Comments" }

/** Loads a real file with the given text, or a missing one without it. */
const loadText = async (text?: string) => {
  const dir = await mkdtemp(path.join(tmpdir(), "learn-suggestions-"))
  const suggestionsPath = path.join(dir, "suggestions.json")
  try {
    if (text !== undefined) await bun.write(suggestionsPath, text)
    return await loadSuggestions(suggestionsPath)
  } finally {
    await rm(dir, { recursive: true })
  }
}

const loadError = async (text?: string) => {
  const suggestions = await loadText(text)
  return isErr(suggestions) ? messageChain(suggestions) : ""
}

describe("loadSuggestions", () => {
  it("should load an addition, a rewording, a merge, and a removal", async () => {
    const suggestions = [
      { ...BASE, oldTexts: [], newText: "New rule" },
      { ...BASE, oldTexts: ["Old rule"], newText: "Better rule" },
      { ...BASE, oldTexts: ["One rule", "Another rule"], newText: "Merged rule" },
      { ...BASE, oldTexts: ["Useless rule"] },
    ]

    expect(await loadText(JSON.stringify(suggestions))).toStrictEqual(suggestions)
  })

  it("should load an empty list", async () => {
    expect(await loadText("[]")).toStrictEqual([])
  })

  it("should reject a suggestion that changes nothing", async () => {
    const error = await loadError(JSON.stringify([{ ...BASE, oldTexts: [] }]))

    expect(error).toContain("failed to validate the suggestions")
  })

  it("should reject a missing file", async () => {
    expect(await loadError()).toContain("failed to read the suggestions")
  })

  it("should reject text that isn't JSON", async () => {
    expect(await loadError("not json")).toContain("failed to parse the suggestions")
  })
})
