import type { Host } from "tsinfra"
import { PRIVATE_FILE_MODE } from "tsinfra"

/** Writes OrbStack's config, which hides its share from Finder. */
export const setupOrbStack = async (h: Host) => {
  // Write the file instead of linking it, because OrbStack replaces a link with a regular file when it saves.
  // `orb config` could set this too, but it starts OrbStack's VM even to read a setting.
  await h.file("~/.orbstack/vmconfig.json", JSON.stringify({ mount_hide_shared: true }, undefined, "\t"), {
    mode: PRIVATE_FILE_MODE,
  })
}
