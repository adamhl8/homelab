import type { ExtensionAPI } from "@earendil-works/pi-coding-agent"
import { type } from "arktype"

const typeParametersSchema = type({ message: "string" })

const otherExtension = (pi: ExtensionAPI) => {
  // Reach the workflow tool the way a codemode script does.
  pi.registerTool({
    name: "use_workflow_from_script",
    label: "Script",
    description: "Use the workflow tool from a script",
    parameters: type("object").toJsonSchema(),
    // oxlint-disable-next-line max-params - Pi passes them in this order
    execute: async (_id, _params, _signal, _onUpdate, ctx) => {
      await ctx.executeTool("workflow", { action: "finish", folder: "keep" })
      return { content: [], details: undefined }
    },
  })

  // Type a message or a command the way the user does while the agent works.
  pi.registerTool({
    name: "type_message",
    label: "Type",
    description: "Type a message",
    parameters: typeParametersSchema.toJsonSchema(),
    execute: async (_id, params) => {
      await Promise.resolve()
      const { message } = typeParametersSchema.assert(params)
      pi.sendUserMessage(message, { deliverAs: "steer", expandPromptTemplates: true })
      return { content: [{ type: "text", text: "Typed it." }], details: undefined }
    },
  })

  pi.registerCommand("add-note", {
    handler: async () => {
      await Promise.resolve()
      pi.sendMessage({ customType: "note", content: "A note.", display: true }, { triggerTurn: false })
    },
  })

  pi.registerCommand("compact-now", {
    handler: async (_args, ctx) => {
      const { promise, resolve, reject } = Promise.withResolvers<unknown>()
      ctx.compact({ onComplete: resolve, onError: reject })
      await promise
    },
  })

  pi.registerCommand("tools", {
    handler: async (_args, ctx) => {
      await Promise.resolve()
      ctx.ui.notify(pi.getActiveTools().includes("workflow") ? "has the workflow tool" : "no workflow tool")
    },
  })

  pi.registerCommand("go-back", {
    handler: async (_args, ctx) => {
      const lastMessage = ctx.sessionManager
        .getBranch()
        .findLast((entry) => entry.type === "message" && entry.message.role === "user")
      if (lastMessage) await ctx.navigateTree(lastMessage.id)
    },
  })

  pi.registerCommand("go-back-to-start", {
    handler: async (_args, ctx) => {
      const start = ctx.sessionManager
        .getBranch()
        .find((entry) => entry.type === "custom" && entry.customType === "workflow")
      if (start) await ctx.navigateTree(start.id)
    },
  })
}

export default otherExtension
