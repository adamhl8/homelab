import { type } from "arktype"
import { uniq } from "es-toolkit"

const importedTypesSchema = type({
  "UTTypeConformsTo?": "string | string[]",
  "UTTypeTagSpecification?": { "public.filename-extension?": "string | string[]" },
}).array()

const documentTypesSchema = type({
  "LSHandlerRank?": "string",
  "CFBundleTypeExtensions?": "string[]",
}).array()

const MEDIA_TYPES = new Set(["public.movie", "public.audio"])
const PRIMARY_RANKS = new Set<string | undefined>(["Default", "Owner"])

const toList = (value: string | string[] | undefined): string[] => [value ?? []].flat()

const toUniqueExtensions = (extensions: string[]) => uniq(extensions.map((extension) => extension.toLowerCase()))

/**
 * Returns the extensions of IINA's `UTImportedTypeDeclarations` that are movies or audio, like its own button to become
 * the default app. Its document types are too broad because they rank GIFs and folders as its default too.
 */
export const toIinaExtensions = (importedTypes: unknown): string[] => {
  const validImportedTypes = importedTypesSchema.assert(importedTypes)
  const mediaTypes = validImportedTypes.filter(({ UTTypeConformsTo }) =>
    toList(UTTypeConformsTo).some((parentType) => MEDIA_TYPES.has(parentType)),
  )
  return toUniqueExtensions(
    mediaTypes.flatMap(({ UTTypeTagSpecification }) => toList(UTTypeTagSpecification?.["public.filename-extension"])),
  )
}

/** Returns the extensions of Keka's `CFBundleDocumentTypes` that it ranks as a default, which leaves out disk images. */
export const toKekaExtensions = (documentTypes: unknown): string[] => {
  const validDocumentTypes = documentTypesSchema.assert(documentTypes)
  const primaryTypes = validDocumentTypes.filter(({ LSHandlerRank }) => PRIMARY_RANKS.has(LSHandlerRank))
  return toUniqueExtensions(primaryTypes.flatMap(({ CFBundleTypeExtensions = [] }) => CFBundleTypeExtensions))
}
