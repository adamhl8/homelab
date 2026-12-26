import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"

import { addMissingTexts, saveMissingTexts } from "#hosts/macbook/files/pi/extensions/workflow/added-texts.ts"
import {
  loadAttachedWorkflow,
  syncWorkflowTool,
} from "#hosts/macbook/files/pi/extensions/workflow/attached-workflow.ts"
import { registerWorkflowCommand } from "#hosts/macbook/files/pi/extensions/workflow/command.ts"
import { createDisplay } from "#hosts/macbook/files/pi/extensions/workflow/display.ts"
import { registerWorkflowTool } from "#hosts/macbook/files/pi/extensions/workflow/tool.ts"

const workflowExtension = (pi: ExtensionAPI) => {
  const display = createDisplay()

  const updateToolAndDisplay = async (ctx: ExtensionContext) => {
    const workflow = await loadAttachedWorkflow(ctx)
    syncWorkflowTool(pi, workflow)
    display.update(workflow)
  }

  registerWorkflowTool(pi)
  registerWorkflowCommand(pi, async (ctx) => {
    await updateToolAndDisplay(ctx)
    // Add the texts now, because compacting right after a stop would leave nothing that says it stopped.
    // During a reply, `turn_end` adds them.
    if (ctx.isIdle()) await saveMissingTexts({ pi, ctx })
  })

  pi.on("session_start", async (_event, ctx) => {
    display.open(ctx)
    await updateToolAndDisplay(ctx)
  })
  pi.on("session_tree", async (_event, ctx) => {
    await updateToolAndDisplay(ctx)
  })
  pi.on("before_agent_start", async (_event, ctx) => {
    await updateToolAndDisplay(ctx)
    await saveMissingTexts({ pi, ctx })
  })
  pi.on("turn_end", async (_event, ctx) => {
    await updateToolAndDisplay(ctx)
    await saveMissingTexts({ pi, ctx })
  })
  // Cover a compaction in the middle of a reply. Leave saving to `turn_end`, because Pi would only save it after the
  // response, and `turn_end` would add it a second time.
  pi.on("context", async ({ messages }, ctx) => ({ messages: await addMissingTexts({ pi, ctx }, messages) }))
}

export default workflowExtension
