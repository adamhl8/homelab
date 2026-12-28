import type { Host } from "tsinfra"
import { PRIVATE_DIRECTORY_MODE, PRIVATE_FILE_MODE } from "tsinfra"

import { secret } from "#hosts/lib/sops.ts"

/** Writes getbook's registration, only when there isn't one. */
export const setupGetbook = async (h: Host) => {
  await h.dir("~/.config/getbook", { mode: PRIVATE_DIRECTORY_MODE })
  // Keep an existing registration, because the books claimed with it are tied to it.
  await h.file("~/.config/getbook/registration.json", await secret("getbook_registration"), {
    secret: true,
    mode: PRIVATE_FILE_MODE,
    overwrite: false,
  })
}
