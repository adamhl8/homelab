import { type } from "arktype"
import type { Host, StepNeeds } from "tsinfra"

import { formatSkillUpdates } from "#hosts/integrations/pi-skills/skill-lock.ts"

// The skills CLI's name for Pi, for its `--agent` flag.
const SKILLS_AGENT = "pi"

const READ_SKILL_LOCK = "cat ~/.agents/.skill-lock.json"

const installedSkillSchema = type({ name: "string", agents: "string[]", source: "string | null" })
const installedSkillsSchema = type("string.json.parse").to(installedSkillSchema.array())

/** Builds the command that installs a skill, or reinstalls it when it's already there. */
const toAddCommand = (name: string, source: string) =>
  `skills add "${source}" --global --skill "${name}" --agent ${SKILLS_AGENT} --yes`

const toRemoveCommand = (name: string) => `skills remove "${name}" --global --agent ${SKILLS_AGENT} --yes`

interface PiSkillsOptions {
  /** The steps that install the `skills` CLI. The plan waits for them instead of failing when it isn't there yet. */
  needs?: StepNeeds
}

/**
 * Makes the skills the `skills` CLI has installed for Pi exactly `sources`, and updates them on every apply. `sources`
 * maps each skill's name to the GitHub repo that has it, like `github/gh-stack`. The CLI installs Pi's skills to
 * `~/.agents/skills`, which Pi reads by itself.
 */
export const piSkills = async (h: Host, sources: Record<string, string>, options: PiSkillsOptions = {}) => {
  const { needs = [] } = options
  const wantedNames = new Set(Object.keys(sources))

  const skillsResult = await h.ensure("Pi skills", {
    needs,
    want: wantedNames,
    check: async ({ read }) => {
      const listJson = await read("skills list --global --json")
      const validInstalled = installedSkillsSchema.assert(listJson)
      // Leave out skills without a source, like the ones linked from the repo, because the CLI didn't install them.
      // Match `Pi`, the display name the CLI lists under `agents`.
      const managed = validInstalled.filter(({ agents, source }) => source !== null && agents.includes("Pi"))
      const managedNames = managed.map(({ name }) => name)
      return new Set(managedNames)
    },
    fix: async ({ exec }, { missing, extra }) => {
      const missingSources = Object.entries(sources).filter(([name]) => missing.includes(name))
      for (const [name, source] of missingSources) await exec(toAddCommand(name, source))
      for (const name of extra) await exec(toRemoveCommand(name))
    },
  })

  // Reinstall every skill on every apply, because a skill's repo can change when the list doesn't.
  // Use `skills add` because `skills update` fetches only the skill's folder.
  // That finds nothing in some repos, like arktype's.
  await h.run("Update Pi skills", {
    after: "always",
    command: async ({ exec }) => {
      // Compare the lock file because `skills add` prints the same thing whether or not the skill changed.
      const before = await exec(READ_SKILL_LOCK)
      for (const [name, source] of Object.entries(sources)) await exec(toAddCommand(name, source))
      const after = await exec(READ_SKILL_LOCK)
      return formatSkillUpdates(before, after)
    },
  })

  return skillsResult
}
