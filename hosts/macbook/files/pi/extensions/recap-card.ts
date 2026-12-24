// Draws the recap card from `@nicknisi/pi-recap`, which cuts long lines off at the edge of the terminal.
// Pi uses this renderer because our own extensions load before packages.
// Remove this once the package can wrap lines.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent"
import { Box, Text } from "@earendil-works/pi-tui"

const COLLAPSED_LINES = 5

/** What `@nicknisi/pi-recap` saves in the session for each recap. */
interface Recap {
  summary: string
  ts: number
}

const recapCardExtension = (pi: ExtensionAPI) => {
  pi.registerEntryRenderer<Recap>("recap", (entry, { expanded }, theme) => {
    if (!entry.data) return

    const { summary, ts } = entry.data
    const lines = summary.split("\n").filter((line) => line.trim() !== "")
    const visibleLines = expanded ? lines : lines.slice(0, COLLAPSED_LINES)
    const title = `${theme.bold("Recap")} · ${new Date(ts).toLocaleTimeString()}`
    const card = [title, ...visibleLines].join("\n")

    const box = new Box(1, 0, (text) => theme.bg("customMessageBg", text))
    box.addChild(new Text(theme.fg("dim", card), 0, 0))
    return box
  })
}

export default recapCardExtension
