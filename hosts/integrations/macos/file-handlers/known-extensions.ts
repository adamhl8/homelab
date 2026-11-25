import type { Host } from "tsinfra"

import { isDynamicType } from "#hosts/integrations/macos/file-handlers/extensions.ts"
import { contentTypesSchema, lookUpContentTypes } from "#hosts/integrations/macos/file-handlers/launch-services.ts"
import { OSASCRIPT, toJxa } from "#hosts/integrations/macos/shared/jxa.ts"

/** Returns the ones in `extensions` that macOS has a content type for, so `fileHandlers` can set them. */
export const readKnownExtensions = async (h: Host, extensions: string[]): Promise<string[]> => {
  const script = toJxa(lookUpContentTypes, extensions)
  const output = await h.read(OSASCRIPT, { env: { SCRIPT: script } })
  const contentTypes = contentTypesSchema.assert(output)
  return extensions.filter((extension) => !isDynamicType(contentTypes[extension] ?? ""))
}
