import { afterAll, beforeAll, describe, expect, it } from "bun:test"
import { mkdir, symlink } from "node:fs/promises"
import path from "node:path"
import process from "node:process"

import { makeTempDir } from "@adamhl8/configs/test"
import bun from "bun"
import { isErr, messageChain } from "ts-explicit-errors"

import type { Suggestion } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"
import { groupSuggestions, loadSuggestions } from "#hosts/macbook/files/pi/extensions/learn/suggestions.ts"

const BASE = { title: "Title", reason: "What happened.", file: "/project/AGENTS.md", section: "Comments" }

/** Loads a real file with the given text, or a missing one without it. */
const loadText = async (text?: string) => {
  const suggestionsPath = path.join(await makeTempDir(), "suggestions.json")
  if (text !== undefined) await bun.write(suggestionsPath, text)
  return loadSuggestions(suggestionsPath)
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

const suggest = (title: string, file: string): Suggestion => ({ ...BASE, title, file, oldTexts: [], newText: "New" })

/** Groups the suggestions, and lists each group's name, file, and titles. */
const summarize = async (suggestions: Suggestion[]) => {
  const groups = await groupSuggestions(suggestions)
  return groups.map((group) => [group.name, group.file, group.suggestions.map(({ title }) => title).join(" ")])
}

describe("groupSuggestions", () => {
  const realAgentDir = process.env["PI_CODING_AGENT_DIR"]
  let dir = ""
  let agentDir = ""
  let repoDir = ""

  // Link the global file and the skills into a repo, the way `linkFiles` does.
  beforeAll(async () => {
    dir = await makeTempDir()
    agentDir = path.join(dir, "agent")
    repoDir = path.join(dir, "repo")
    await mkdir(agentDir)
    await bun.write(path.join(repoDir, "AGENTS.md"), "")
    await bun.write(path.join(repoDir, "pi/AGENTS.md"), "")
    await bun.write(path.join(repoDir, "pi/skills/typescript/SKILL.md"), "")
    await bun.write(path.join(repoDir, "pi/skills/pr-description/SKILL.md"), "")
    await symlink(path.join(repoDir, "pi/AGENTS.md"), path.join(agentDir, "AGENTS.md"))
    await symlink(path.join(repoDir, "pi/skills"), path.join(agentDir, "skills"))
    process.env["PI_CODING_AGENT_DIR"] = agentDir
  })

  afterAll(() => {
    // oxlint-disable-next-line e18e/no-delete-property - Setting it to `undefined` stores that as text
    if (realAgentDir === undefined) delete process.env["PI_CODING_AGENT_DIR"]
    else process.env["PI_CODING_AGENT_DIR"] = realAgentDir
  })

  it("should put the global file first, then the project's, then each skill, and keep the order inside each", async () => {
    const globalFile = path.join(agentDir, "AGENTS.md")
    const projectFile = path.join(repoDir, "AGENTS.md")
    const typescriptFile = path.join(agentDir, "skills/typescript/SKILL.md")
    const prFile = path.join(agentDir, "skills/pr-description/SKILL.md")

    expect(
      await summarize([
        suggest("A", typescriptFile),
        suggest("B", projectFile),
        suggest("C", globalFile),
        suggest("D", prFile),
        suggest("E", projectFile),
        suggest("F", typescriptFile),
        suggest("G", globalFile),
      ]),
    ).toStrictEqual([
      ["Global AGENTS.md", globalFile, "C G"],
      ["Project AGENTS.md", projectFile, "B E"],
      ["typescript skill", typescriptFile, "A F"],
      ["pr-description skill", prFile, "D"],
    ])
  })

  it("should recognize the global file and a skill by the paths their links point to", async () => {
    const globalFile = path.join(agentDir, "AGENTS.md")
    const linkedGlobalFile = path.join(repoDir, "pi/AGENTS.md")
    const linkedSkillFile = path.join(repoDir, "pi/skills/typescript/SKILL.md")

    expect(
      await summarize([suggest("A", globalFile), suggest("B", linkedGlobalFile), suggest("C", linkedSkillFile)]),
    ).toStrictEqual([
      ["Global AGENTS.md", globalFile, "A B"],
      ["typescript skill", linkedSkillFile, "C"],
    ])
  })

  it("should group files that don't exist yet", async () => {
    const projectFile = path.join(dir, "new-project/AGENTS.md")
    const skillFile = path.join(agentDir, "skills/typescript/references/tests.md")

    expect(await summarize([suggest("A", skillFile), suggest("B", projectFile)])).toStrictEqual([
      ["Project AGENTS.md", projectFile, "B"],
      ["typescript skill", skillFile, "A"],
    ])
  })
})
