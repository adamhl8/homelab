import { readdir } from "node:fs/promises"

import type { Host } from "tsinfra"
import { PUBLIC_EXECUTABLE_MODE } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"

const BIN = `${MACBOOK}/bin`

/** Links each script in `bin/` into `~/bin`, as an executable. */
export const setupBin = async (h: Host) => {
  const scripts = await readdir(BIN)
  // Skip hidden files so a stray `.DS_Store` never lands in `~/bin`.
  const visible = scripts.filter((script) => !script.startsWith("."))
  const links = visible.map(
    (script) => [`~/bin/${script}`, { source: `${BIN}/${script}`, mode: PUBLIC_EXECUTABLE_MODE }] as const,
  )
  await linkFiles(h, Object.fromEntries(links))
}
