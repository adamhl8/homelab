import type { Host } from "tsinfra"
import { fileHandlers, readInfoPlist, readKnownExtensions } from "tsinfra/integrations/macos/file-handlers"

import type { SetupOptions } from "#hosts/lib/setup-options.ts"
import { toKekaExtensions } from "#hosts/macbook/apps/keka/extensions.ts"

const KEKA_APP = "/Applications/Keka.app"

/** Opens archives in Keka. `needs` is the steps that install Keka. */
export const setupKeka = async (h: Host, options: SetupOptions) => {
  const { needs } = options
  const documentTypes = await readInfoPlist(h, KEKA_APP, "CFBundleDocumentTypes")
  const extensions = documentTypes === undefined ? [] : toKekaExtensions(documentTypes)
  // Drop the ones macOS has no type for, because Keka lists some, like `cbz`.
  await fileHandlers(h, { [KEKA_APP]: await readKnownExtensions(h, extensions) }, { label: "Keka", needs })
}
