import type { Host } from "tsinfra"
import { PRIVATE_DIRECTORY_MODE, PRIVATE_FILE_MODE, PUBLIC_FILE_MODE } from "tsinfra"

interface Keypair {
  pri: string
  pub: string
}

// Add a trailing newline because OpenSSH rejects a private key without one.
const withNewline = (content: string): string => (content.endsWith("\n") ? content : `${content}\n`)

/** Writes each keypair in `keypairs` into `~/.ssh`, keyed by file name. */
export const sshKeys = async (h: Host, keypairs: Record<string, Keypair>) => {
  await h.dir("~/.ssh", { mode: PRIVATE_DIRECTORY_MODE })

  for (const [file, { pri, pub }] of Object.entries(keypairs)) {
    await h.file(`~/.ssh/${file}`, withNewline(pri), { secret: true, mode: PRIVATE_FILE_MODE })
    await h.file(`~/.ssh/${file}.pub`, withNewline(pub), { mode: PUBLIC_FILE_MODE })
  }
}
