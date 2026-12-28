import type { Host } from "tsinfra"
import { PRIVATE_FILE_MODE } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"

const ZED = `${MACBOOK}/apps/zed`

/** Links Zed's config, and the config of Codebook, its spell checker. */
export const setupZed = async (h: Host) => {
  await linkFiles(h, {
    "~/.config/zed/settings.json": { source: `${ZED}/settings.json`, mode: PRIVATE_FILE_MODE },
    "~/.config/zed/keymap.json": `${ZED}/keymap.json`,
    "~/.config/zed/tasks.json": `${ZED}/tasks.json`,
    "~/.config/zed/snippets/typescript.json": `${ZED}/snippets/typescript.json`,
    "~/.config/codebook/codebook.toml": `${ZED}/codebook.toml`,
  })
}
