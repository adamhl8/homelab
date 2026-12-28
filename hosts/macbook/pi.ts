import type { Host } from "tsinfra"
import { PRIVATE_FILE_MODE } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { piSkills } from "#hosts/integrations/pi-skills.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"
import type { SetupOptions } from "#hosts/lib/setup-options.ts"

const PI = `${MACBOOK}/pi`

// Matches the lines of `pi update --extensions` for a package that moved, like `  npm:pi-lens 4.7.0 -> 4.8.0`, and its
// warning for one that should have, like `npm:pi-lens is still 4.7.0 (registry reports 4.8.0)`.
const PI_UPDATE_LINE = /^ {2}\S.* -> | is still /v

/** Links Pi's config, and installs and updates its skills and packages. `needs` is the steps that install `skills`. */
export const setupPi = async (h: Host, options: SetupOptions) => {
  const { needs } = options

  await linkFiles(h, {
    "~/.pi/agent/settings.json": `${PI}/settings.json`,
    "~/.pi/agent/AGENTS.md": `${PI}/AGENTS.md`,
    "~/.pi/agent/keybindings.json": `${PI}/keybindings.json`,
    "~/.pi/agent/mcp.json": `${PI}/mcp.json`,
    "~/.pi/agent/extensions/dictation.ts": `${PI}/extensions/dictation.ts`,
    "~/.pi/agent/extensions/footer.ts": `${PI}/extensions/footer.ts`,
    "~/.pi/agent/extensions/learn.ts": `${PI}/extensions/learn.ts`,
    "~/.pi/agent/extensions/notify.ts": `${PI}/extensions/notify.ts`,
    "~/.pi/agent/extensions/separator.ts": `${PI}/extensions/separator.ts`,
    "~/.pi/agent/extensions/workflow.ts": `${PI}/extensions/workflow.ts`,
    "~/.pi/agent/extensions/subagent/config.json": `${PI}/subagents.json`,
    "~/.pi-lens/config.json": `${PI}/pi-lens-global.json`,
    // Use owner-only because Pi Voice writes it 600.
    "~/.pi/agent/pi-voice.json": { source: `${PI}/pi-voice.json`, mode: PRIVATE_FILE_MODE },
    "~/.pi/agent/web-search.json": `${PI}/web-search.json`,
    "~/.pi/agent/configs/session-name.json": `${PI}/session-name.json`,
    "~/.pi/agent/skills": `${PI}/skills`,
    "~/.pi/agent/prompts": `${PI}/prompts`,
    "~/.pi/agent/workflows": `${PI}/workflows`,
  })

  await piSkills(
    h,
    {
      "agent-browser": "vercel-labs/agent-browser",
      arktype: "arktypeio/arktype",
      daisyui: "saadeghi/daisyui",
      "frontend-design": "anthropics/skills",
      "gh-stack": "github/gh-stack",
      "openscreen-demo": "getopenscreen/openscreen",
    },
    { needs },
  )

  // Write the file instead of linking it, because CC Safety Net refuses to read a linked one.
  // It checks only Pi's own shell tools by default, so list the ones our Pi packages add.
  await h.file(
    "~/.cc-safety-net/rules/rule.json",
    `${JSON.stringify({ version: 1, rules: [], command_tools: ["bg_run"] }, undefined, 2)}\n`,
  )

  await h.run("Update Pi packages", {
    after: "always",
    command: async ({ exec }) => {
      const output = await exec("pi update --extensions")
      const updateLines = output.split("\n").filter((line) => PI_UPDATE_LINE.test(line))
      return updateLines.map((line) => line.trim()).join("\n")
    },
  })
}
