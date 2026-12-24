import { type } from "arktype"

const SHORT_COMMIT_LENGTH = 7

// `skillFolderHash` covers only the skill's own files, and `commit` is the commit of the whole repo.
const lockedSkillSchema = type({ commit: "string", skillFolderHash: "string" })
const skillLockSchema = type("string.json.parse").to({ skills: { "[string]": lockedSkillSchema } })

/**
 * Formats a line for each skill whose files changed between two reads of the `skills` CLI's lock file, like `gh-stack
 * d4ab7ab -> 80b6d6e`.
 */
export const formatSkillUpdates = (beforeJson: string, afterJson: string): string => {
  const before = skillLockSchema.assert(beforeJson)
  const after = skillLockSchema.assert(afterJson)

  const lines = Object.entries(after.skills).flatMap(([name, newSkill]) => {
    const oldSkill = before.skills[name]
    if (oldSkill === undefined || oldSkill.skillFolderHash === newSkill.skillFolderHash) return []
    const oldCommit = oldSkill.commit.slice(0, SHORT_COMMIT_LENGTH)
    const newCommit = newSkill.commit.slice(0, SHORT_COMMIT_LENGTH)
    return [`${name} ${oldCommit} -> ${newCommit}`]
  })
  return lines.join("\n")
}
