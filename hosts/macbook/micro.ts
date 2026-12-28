import type { Host } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"

const MICRO = `${MACBOOK}/micro`

/** Links Micro's key bindings. */
export const setupMicro = async (h: Host) => {
  await linkFiles(h, { "~/.config/micro/bindings.json": `${MICRO}/bindings.json` })
}
