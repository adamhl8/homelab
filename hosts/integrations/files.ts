import type { FileMode, Host } from "tsinfra"
import { PUBLIC_DIRECTORY_MODE, PUBLIC_FILE_MODE } from "tsinfra"

/** A source as its full path, or with the mode it should have. */
type LinkSource = string | { source: string; mode: FileMode }

const getDefaultMode = async (h: Host, source: string): Promise<FileMode> => {
  const { exitCode } = await h.inspect(`test -d "${source}"`)
  return exitCode === 0 ? PUBLIC_DIRECTORY_MODE : PUBLIC_FILE_MODE
}

/**
 * Links each path on the host to its source, so an app's edits show up in the repo. Sets each source's mode,
 * `PUBLIC_DIRECTORY_MODE` for a directory and `PUBLIC_FILE_MODE` for a file unless the entry gives one.
 */
export const linkFiles = async (h: Host, links: Record<string, LinkSource>) => {
  for (const [destination, entry] of Object.entries(links)) {
    const { source, mode: entryMode } = typeof entry === "string" ? { source: entry, mode: undefined } : entry
    const mode = entryMode ?? (await getDefaultMode(h, source))
    await h.link(destination, source, { targetAttributes: { mode } })
  }
}
