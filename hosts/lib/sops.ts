import os from "node:os"
import path from "node:path"
import process from "node:process"

import { type } from "arktype"
import bun, { $ } from "bun"

import { SECRETS } from "#hosts/lib/paths.ts"

const AGE_KEY = path.join(os.homedir(), ".config/sops/age/keys.txt")

const credentialsSchema = type("Record<string, string>")
const sshKeypairSchema = type({ pri: "string", pub: "string" })
type SshKeypair = typeof sshKeypairSchema.infer
const sshKeysSchema = type({ "[string]": sshKeypairSchema })

// Cache the decrypted files because every `sops -d` is a separate decryption.
const decrypted = new Map<string, Promise<unknown>>()

const decrypt = async (file: string): Promise<unknown> => {
  if (!(await bun.file(AGE_KEY).exists())) throw new Error(`no age identity at ${AGE_KEY}, run ./bootstrap.sh`)
  const output: unknown = await $`sops -d --output-type json ${path.join(SECRETS, file)}`
    .env({ ...process.env, SOPS_AGE_KEY_FILE: AGE_KEY })
    .quiet()
    .json()
  return output
}

/** Returns `key` from `secrets/credentials.yaml`, decrypted with SOPS on this machine. */
export const secret = async (key: string): Promise<string> => {
  const credentials = await decrypted.getOrInsertComputed("credentials.yaml", decrypt)
  const validCredentials = credentialsSchema.assert(credentials)
  const value = validCredentials[key]
  if (value === undefined) throw new Error(`no '${key}' in secrets/credentials.yaml`)
  return value
}

/** Returns the `name` keypair from `secrets/ssh.yaml`, decrypted with SOPS on this machine. */
export const sshKey = async (name: string): Promise<SshKeypair> => {
  const keys = await decrypted.getOrInsertComputed("ssh.yaml", decrypt)
  const validKeys = sshKeysSchema.assert(keys)
  const keypair = validKeys[name]
  if (keypair === undefined) throw new Error(`no '${name}' in secrets/ssh.yaml`)
  return keypair
}
