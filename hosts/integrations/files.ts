import { readdir } from "node:fs/promises"
import path from "node:path"

import type { FileMode, Host } from "tsinfra"
import { PUBLIC_DIRECTORY_MODE, PUBLIC_EXECUTABLE_MODE, PUBLIC_FILE_MODE } from "tsinfra"

import { HOSTS } from "#hosts/lib/paths.ts"

/** A source as its path under `hosts/`, or with the mode it should have. */
export type LinkSource = string | { source: string; mode: FileMode }

const getDefaultMode = async (h: Host, target: string): Promise<FileMode> => {
  const { exitCode } = await h.inspect(`test -d "${target}"`)
  return exitCode === 0 ? PUBLIC_DIRECTORY_MODE : PUBLIC_FILE_MODE
}

/**
 * Links each path on the host to its source under `hosts/`, so an app's edits show up in the repo. Sets each source's
 * mode, `PUBLIC_DIRECTORY_MODE` for a directory and `PUBLIC_FILE_MODE` for a file unless the entry gives one.
 */
export const linkFiles = async (h: Host, files: Record<string, LinkSource>) => {
  for (const [destination, entry] of Object.entries(files)) {
    const { source, mode: entryMode } = typeof entry === "string" ? { source: entry, mode: undefined } : entry
    const target = path.join(HOSTS, source)
    const mode = entryMode ?? (await getDefaultMode(h, target))
    await h.link(destination, target, { targetAttributes: { mode } })
  }
}

/** Returns each script in `hosts/files/bin`, mapped to its path in `~/bin`, as an executable. */
export const binScripts = async (): Promise<Record<string, LinkSource>> => {
  const scripts = await readdir(path.join(HOSTS, "files/bin"))
  // Skip hidden files so a stray `.DS_Store` never lands in `~/bin`.
  const visible = scripts.filter((script) => !script.startsWith("."))
  return Object.fromEntries(
    visible.map((script) => [`~/bin/${script}`, { source: `files/bin/${script}`, mode: PUBLIC_EXECUTABLE_MODE }]),
  )
}
