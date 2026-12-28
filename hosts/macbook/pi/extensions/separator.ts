import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent"
import type { Color, TerminalColors } from "@earendil-works/pi-tui"
import { mixColors, rgbColor } from "@earendil-works/pi-tui"

const LINE_CHARACTER = "─"
/** The share of the theme's accent color in the line. The rest is the terminal's background. */
const MIDDLE_ACCENT_AMOUNT = 0.6
const END_ACCENT_AMOUNT = 0.2
const COLOR_QUERY_TIMEOUT_MS = 100

const formatFadingLine = (background: Color, theme: Theme, width: number): string => {
  const middle = (width - 1) / 2
  const characters = Array.from({ length: width }, (_, column) => {
    // Divide by at least 1, because the middle of a single column is 0.
    const distance = Math.abs(column - middle) / Math.max(middle, 1)
    const accentAmount = MIDDLE_ACCENT_AMOUNT + (END_ACCENT_AMOUNT - MIDDLE_ACCENT_AMOUNT) * distance
    const color = mixColors(background, theme.colors.accent, accentAmount, "srgb")
    return theme.style(LINE_CHARACTER, { fg: color })
  })
  return characters.join("")
}

/**
 * Draws a line between the agent's output and everything that's shown above the input. `settings.json` lists this
 * extension so that it loads first, which puts the line on top.
 */
const separatorExtension = (pi: ExtensionAPI) => {
  pi.on("session_start", (_event, ctx) => {
    ctx.ui.setWidget("separator", (tui, theme) => {
      let background: Color | undefined

      const updateBackground = (colors: TerminalColors) => {
        if (!colors.background) return
        const { r, g, b } = colors.background
        background = rgbColor(r, g, b)
        tui.requestRender()
      }
      const loadBackground = async () => {
        const colors = await tui.queryTerminalColors({
          timeoutMs: COLOR_QUERY_TIMEOUT_MS,
          onLateReply: updateBackground,
        })
        updateBackground(colors)
      }
      void loadBackground()

      return {
        render: (width) => {
          const line = background
            ? formatFadingLine(background, theme, width)
            : theme.fg("borderMuted", LINE_CHARACTER.repeat(width))
          return [line, ""]
        },
        invalidate: () => {
          // `render` caches nothing, so there's nothing to clear.
        },
      }
    })
  })
}

export default separatorExtension
