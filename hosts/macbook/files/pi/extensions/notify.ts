import process from "node:process"

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"

const BELL = "\u0007"
const NOTIFY = "\u001B]777;notify"

/** Shows a macOS notification through the terminal, which skips it while the session is in view. */
const notify = (ctx: ExtensionContext, title: string) => {
  if (ctx.mode !== "tui") return

  // Zed turns a bell into a notification, but Ghostty only bounces its Dock icon for one.
  // The body is empty because Ghostty adds the terminal's title, which names the session and project.
  const isGhostty = process.env["TERM_PROGRAM"] === "ghostty"
  process.stdout.write(isGhostty ? `${NOTIFY};${title};${BELL}` : BELL)
}

const notifyExtension = (pi: ExtensionAPI) => {
  pi.on("agent_settled", (event, ctx) => {
    if (!event.aborted) notify(ctx, "Pi finished")
  })
  pi.on("ui_prompt_start", (_event, ctx) => {
    notify(ctx, "Pi has a question")
  })
}

export default notifyExtension
