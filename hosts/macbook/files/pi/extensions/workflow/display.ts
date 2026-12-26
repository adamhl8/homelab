import type { ExtensionContext } from "@earendil-works/pi-coding-agent"

import type { AttachedWorkflow } from "#hosts/macbook/files/pi/extensions/workflow/attached-workflow.ts"
import { formatDisplay } from "#hosts/macbook/files/pi/extensions/workflow/display-lines.ts"

/** Shows the workflow's stages above the input. */
export const createDisplay = () => {
  let workflow: AttachedWorkflow
  let requestRender: (() => void) | undefined

  return {
    /** Call this only once per session, because Pi moves a widget below the others each time it's set. */
    open: (ctx: ExtensionContext) => {
      ctx.ui.setWidget("workflow", (tui, theme) => {
        requestRender = () => {
          tui.requestRender()
        }
        return {
          render: (width) => formatDisplay(workflow, theme, width),
          invalidate: () => {
            // `render` caches nothing, so there's nothing to clear.
          },
        }
      })
    },
    update: (newWorkflow: AttachedWorkflow) => {
      workflow = newWorkflow
      requestRender?.()
    },
  }
}
