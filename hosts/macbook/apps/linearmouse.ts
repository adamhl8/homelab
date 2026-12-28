import type { Host } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"

const LINEARMOUSE = `${MACBOOK}/apps/linearmouse`

/** Links LinearMouse's settings. */
export const setupLinearMouse = async (h: Host) => {
  await linkFiles(h, {
    "~/Library/Application Support/linearmouse/linearmouse.json": `${LINEARMOUSE}/linearmouse.json`,
  })
}
