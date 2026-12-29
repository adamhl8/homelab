import { type } from "arktype"

import { toUniqueExtensions } from "#hosts/lib/extensions.ts"

const documentTypesSchema = type({
  "LSHandlerRank?": "string",
  "CFBundleTypeExtensions?": "string[]",
}).array()

const PRIMARY_RANKS = new Set<string | undefined>(["Default", "Owner"])

/** Returns the extensions of Keka's `CFBundleDocumentTypes` that it ranks as a default, which leaves out disk images. */
export const toKekaExtensions = (documentTypes: unknown): string[] => {
  const validDocumentTypes = documentTypesSchema.assert(documentTypes)
  const primaryTypes = validDocumentTypes.filter(({ LSHandlerRank }) => PRIMARY_RANKS.has(LSHandlerRank))
  return toUniqueExtensions(primaryTypes.flatMap(({ CFBundleTypeExtensions = [] }) => CFBundleTypeExtensions))
}
