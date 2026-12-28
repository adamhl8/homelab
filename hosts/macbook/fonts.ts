import type { Host } from "tsinfra"

import { githubFonts } from "#hosts/integrations/fonts.ts"
import { secret } from "#hosts/lib/sops.ts"

/** Installs my build of Iosevka. */
export const setupFonts = async (h: Host) => {
  await githubFonts(h, "adamhl8/font-iosevka", { githubToken: await secret("gh_token") })
}
