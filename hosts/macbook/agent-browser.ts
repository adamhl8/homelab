import type { Host } from "tsinfra"

/** Keeps the Chrome that agent-browser runs on its newest version. */
export const setupAgentBrowser = async (h: Host) => {
  // Download agent-browser its own Chrome, because otherwise it runs the everyday one, which then won't open a window.
  // Remove every version except the newest, because it never deletes old ones.
  await h.run("Update agent-browser's Chrome", {
    after: "always",
    command: async ({ exec }) => {
      await exec("agent-browser install")
      const newestFirst = await exec("ls -t ~/.agent-browser/browsers")
      const versions = newestFirst.split("\n").filter((name) => name.startsWith("chrome-"))
      const [newest, ...oldVersions] = versions
      for (const version of oldVersions) await exec(`rm -rf ~/.agent-browser/browsers/"${version}"`)
      const [previous] = oldVersions
      return previous === undefined ? undefined : `${previous} -> ${newest}`
    },
  })
}
