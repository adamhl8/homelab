import path from "node:path"

import type { Host } from "tsinfra"

const MISSING_PLIST_EXIT_CODE = 3

// Check for the file first, because `plutil` exits the same way for a missing file as for a missing key.
const READ_COMMAND = `[ -f "$PLIST" ] || exit ${MISSING_PLIST_EXIT_CODE}; plutil -extract "$KEY" json -o - "$PLIST"`

/**
 * Returns a key of the `Info.plist` of the app at `appPath`, or undefined when there's no app. Fails when the app
 * doesn't have the key.
 */
export const readInfoPlist = async (h: Host, appPath: string, key: string): Promise<unknown> => {
  const plist = path.join(appPath, "Contents/Info.plist")
  const { stdout, stderr, exitCode } = await h.inspect(READ_COMMAND, { env: { PLIST: plist, KEY: key } })
  if (exitCode === MISSING_PLIST_EXIT_CODE) return undefined
  if (exitCode !== 0) throw new Error(`Failed to read '${key}' from '${plist}': ${stderr || stdout}`)
  return JSON.parse(stdout)
}
