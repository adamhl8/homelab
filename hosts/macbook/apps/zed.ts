import type { Host } from "tsinfra"
import { PRIVATE_FILE_MODE } from "tsinfra"
import { fileHandlers } from "tsinfra/integrations/macos/file-handlers"

import { linkFiles } from "#hosts/integrations/files.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"
import type { SetupOptions } from "#hosts/lib/setup-options.ts"

const ZED = `${MACBOOK}/apps/zed`

// Leave out extensions macOS has no type for, like `toml` and `tsx`, because nothing can be set for them.
// Leave out `ts` because macOS counts it as a video, so IINA gets it.
const TEXT_EXTENSIONS = ["css", "js", "json", "log", "md", "sh", "txt", "xml", "yaml", "yml"]

/**
 * Links the configs of Zed and Codebook, its spell checker, and opens text files in Zed. `needs` is the steps that
 * install Zed.
 */
export const setupZed = async (h: Host, options: SetupOptions) => {
  const { needs } = options

  await linkFiles(h, {
    "~/.config/zed/settings.json": { source: `${ZED}/settings.json`, mode: PRIVATE_FILE_MODE },
    "~/.config/zed/keymap.json": `${ZED}/keymap.json`,
    "~/.config/zed/tasks.json": `${ZED}/tasks.json`,
    "~/.config/zed/snippets/typescript.json": `${ZED}/snippets/typescript.json`,
    "~/.config/codebook/codebook.toml": `${ZED}/codebook.toml`,
  })

  await fileHandlers(h, { "/Applications/Zed.app": TEXT_EXTENSIONS }, { label: "Zed", needs })
}
