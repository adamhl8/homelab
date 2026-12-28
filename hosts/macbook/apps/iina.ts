import type { Host } from "tsinfra"

import { iinaPlugins } from "#hosts/integrations/macos/iina-plugins.ts"

/** Installs IINA's plugins. */
export const setupIina = async (h: Host) => {
  // Turn on a plugin added here in `MACOS_DEFAULTS` too.
  await iinaPlugins(h, ["adamhl8/iina-video-cleaner"])
}
