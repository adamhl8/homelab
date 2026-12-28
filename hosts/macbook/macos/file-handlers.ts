import type { Host } from "tsinfra"
import { readInfoPlist, readKnownExtensions } from "tsinfra/integrations/macos/file-handlers"

import { toIinaExtensions, toKekaExtensions } from "#hosts/macbook/macos/file-handlers/rules.ts"

// Leave out extensions macOS has no type for, like `toml` and `tsx`, because nothing can be set for them.
// Leave out `ts` because macOS counts it as a video, so IINA gets it.
const ZED_EXTENSIONS = ["css", "js", "json", "log", "md", "sh", "txt", "xml", "yaml", "yml"]

/** The apps that open each extension. An app that isn't installed yet gets none from its plist. */
export const readFileHandlers = async (h: Host): Promise<Record<string, string[]>> => {
  const iinaTypes = await readInfoPlist(h, "/Applications/IINA.app", "UTImportedTypeDeclarations")
  const kekaTypes = await readInfoPlist(h, "/Applications/Keka.app", "CFBundleDocumentTypes")
  const iinaExtensions = iinaTypes === undefined ? [] : toIinaExtensions(iinaTypes)
  const kekaExtensions = kekaTypes === undefined ? [] : toKekaExtensions(kekaTypes)
  return {
    "/Applications/Adobe Acrobat DC/Adobe Acrobat.app": ["pdf"],
    "/Applications/IINA.app": await readKnownExtensions(h, iinaExtensions),
    // Drop the ones macOS has no type for, because Keka lists some, like `cbz`.
    "/Applications/Keka.app": await readKnownExtensions(h, kekaExtensions),
    "/Applications/Zed.app": ZED_EXTENSIONS,
  }
}
