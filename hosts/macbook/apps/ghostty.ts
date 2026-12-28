import type { Host } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"

const GHOSTTY = `${MACBOOK}/apps/ghostty`

/** Links Ghostty's config. */
export const setupGhostty = async (h: Host) => {
  await linkFiles(h, { "~/.config/ghostty/config": `${GHOSTTY}/config` })
}
