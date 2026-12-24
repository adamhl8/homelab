import { describe, expect, it } from "bun:test"

import { formatSkillUpdates } from "#hosts/integrations/pi-skills/skill-lock.ts"

const OLD_COMMIT = "d4ab7ab47e5b3e3708a27c8c42abcdf4bc321419"
const NEW_COMMIT = "80b6d6e910cc1b7eaa26b961d7721ade21084fed"

const ARKTYPE = { commit: OLD_COMMIT, skillFolderHash: "dc3005a" }
const GH_STACK = { commit: OLD_COMMIT, skillFolderHash: "bde7bcf" }

const buildLockJson = (skills: Record<string, unknown>) => JSON.stringify({ version: 3, skills })

describe("formatSkillUpdates", () => {
  it("should show the commits of each skill whose files changed", () => {
    const before = buildLockJson({ arktype: ARKTYPE, "gh-stack": GH_STACK })
    const after = buildLockJson({ arktype: ARKTYPE, "gh-stack": { commit: NEW_COMMIT, skillFolderHash: "1f58c48" } })

    expect(formatSkillUpdates(before, after)).toBe("gh-stack d4ab7ab -> 80b6d6e")
  })

  it("should leave out a skill when only the rest of its repo changed", () => {
    const before = buildLockJson({ arktype: ARKTYPE })
    const after = buildLockJson({ arktype: { ...ARKTYPE, commit: NEW_COMMIT } })

    expect(formatSkillUpdates(before, after)).toBe("")
  })

  it("should throw when the lock file's format changed", () => {
    const lockJson = buildLockJson({ arktype: { commit: OLD_COMMIT } })

    expect(() => formatSkillUpdates(lockJson, lockJson)).toThrow("skillFolderHash")
  })
})
