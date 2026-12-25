import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { type } from "arktype"

const ENTRY_TYPE = "workflow"

const attachmentSchema = type({ "name?": "string" })

/** Saves which workflow the session is on. The agent never sees it. */
export const attachWorkflow = (pi: ExtensionAPI, name: string): void => {
  pi.appendEntry(ENTRY_TYPE, { name })
}

export const detachWorkflow = (pi: ExtensionAPI): void => {
  pi.appendEntry(ENTRY_TYPE, {})
}

/** Reads only the session's current branch, because `/tree` can go back to before the workflow was started. */
export const getAttachedWorkflow = (ctx: ExtensionContext): string | undefined => {
  const attachments = ctx.sessionManager
    .getBranch()
    .flatMap((entry) => (entry.type === "custom" && entry.customType === ENTRY_TYPE ? [entry.data] : []))
  const attachment = attachmentSchema(attachments.at(-1))
  return attachment instanceof type.errors ? undefined : attachment.name
}
