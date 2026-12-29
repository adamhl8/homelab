import { uniq } from "es-toolkit"

/** Lowercases file extensions, and drops the repeats. */
export const toUniqueExtensions = (extensions: string[]) => uniq(extensions.map((extension) => extension.toLowerCase()))
