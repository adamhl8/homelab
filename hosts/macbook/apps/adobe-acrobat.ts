import type { Host } from "tsinfra"
import { fileHandlers } from "tsinfra/integrations/macos/file-handlers"

import type { SetupOptions } from "#hosts/lib/setup-options.ts"

/** Opens PDFs in Adobe Acrobat. `needs` is the steps that install Acrobat. */
export const setupAdobeAcrobat = async (h: Host, options: SetupOptions) => {
  const { needs } = options
  await fileHandlers(
    h,
    { "/Applications/Adobe Acrobat DC/Adobe Acrobat.app": ["pdf"] },
    { label: "Adobe Acrobat", needs },
  )
}
