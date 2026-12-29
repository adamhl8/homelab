import { type } from "arktype"

import { toUniqueExtensions } from "#hosts/lib/extensions.ts"

const importedTypesSchema = type({
  "UTTypeConformsTo?": "string | string[]",
  "UTTypeTagSpecification?": { "public.filename-extension?": "string | string[]" },
}).array()

const MEDIA_TYPES = new Set(["public.movie", "public.audio"])

const toList = (value: string | string[] | undefined): string[] => [value ?? []].flat()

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
