import type { Host } from "tsinfra"
import { PRIVATE_FILE_MODE } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { sshKeys } from "#hosts/integrations/ssh-keys.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"
import { sshKey } from "#hosts/lib/sops.ts"

const SSH = `${MACBOOK}/ssh`

/** Writes the SSH keys and links the SSH config. */
export const setupSsh = async (h: Host) => {
  await sshKeys(h, { id_ed25519: await sshKey("adam-macbook") })

  // Use owner-only because `ssh_config(5)` asks for it, and the file maps out hosts, users, and keys.
  await linkFiles(h, {
    "~/.ssh/config": { source: `${SSH}/config`, mode: PRIVATE_FILE_MODE },
  })
}
