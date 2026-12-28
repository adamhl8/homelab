import type { Host } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"

const CYBERDROP_DL = `${MACBOOK}/cyberdrop-dl`

/** Links cyberdrop-dl's config. */
export const setupCyberdropDl = async (h: Host) => {
  await linkFiles(h, {
    "~/.config/cyberdrop-dl/config.yaml": `${CYBERDROP_DL}/config.yaml`,
  })
}
