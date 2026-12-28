import path from "node:path"

export const REPO = path.resolve(import.meta.dir, "../..")
export const SECRETS = `${REPO}/secrets`
export const MACBOOK = `${REPO}/hosts/macbook`
