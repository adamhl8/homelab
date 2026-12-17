import type { Host } from "tsinfra"

// Find stale items by their path, because System Events reports `missing value` (`null` in JXA) once the app is gone.
const STALE_NAMES =
  'Application("System Events").loginItems().filter((item) => item.path() === null).map((item) => item.name())'

/**
 * Removes login items whose app is gone, and leaves every other one alone, because apps add their own. Reading login
 * items needs permission to control System Events, so the first `plan` on a fresh Mac asks for it.
 */
export const removeStaleLoginItems = async (h: Host) =>
  h.ensure("No stale login items", {
    want: [],
    check: `osascript -l JavaScript -e '${STALE_NAMES}.join("\\n")'`,
    // Delete by name, because deleting one item shifts the positions of the rest.
    fix: `osascript -l JavaScript -e 'for (const name of ${STALE_NAMES}) Application("System Events").loginItems.byName(name).delete()'`,
  })
