import type { ExtensionContext } from "@earendil-works/pi-coding-agent"

import type { AttachedRun } from "#hosts/macbook/files/pi/extensions/workflow/attached-run.ts"
import { formatDisplay } from "#hosts/macbook/files/pi/extensions/workflow/display-lines.ts"

/** Shows the run's stages above the input. */
export const createDisplay = () => {
  let run: AttachedRun
  let requestRender: (() => void) | undefined

  return {
    /** Call this only once per session, because Pi moves a widget below the others each time it's set. */
    open: (ctx: ExtensionContext) => {
      ctx.ui.setWidget("workflow", (tui, theme) => {
        requestRender = () => {
          tui.requestRender()
        }
        return {
          render: (width) => formatDisplay(run, theme, width),
          invalidate: () => {
            // `render` caches nothing, so there's nothing to clear.
          },
        }
      })
    },
    update: (newRun: AttachedRun) => {
      run = newRun
      requestRender?.()
    },
  }
}
