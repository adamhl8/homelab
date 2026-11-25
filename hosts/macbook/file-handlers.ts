import type { Host } from "tsinfra"

import { readKnownExtensions } from "#hosts/integrations/macos/file-handlers/known-extensions.ts"
import { readInfoPlist } from "#hosts/integrations/macos/shared/info-plist.ts"
import { toIinaExtensions, toKekaExtensions } from "#hosts/macbook/file-handlers/rules.ts"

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
  }
}
