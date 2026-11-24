import { scope } from "arktype"
import { camelCase, sortBy } from "es-toolkit"

// Keep Apple's misspelling of "symbolic" in the ID fields.
const tableScope = scope({
  element: {
    "name?": "string",
    "sybmolichotkey?": "number",
    "slow_sybmolichotkey?": "number",
    "prefs_sybmolichotkey?": "number",
    "elements?": "element[]",
  },
  table: "element[]",
}).export()

type TableElement = typeof tableScope.element.infer

export type ShortcutTable = typeof tableScope.table.infer

export const shortcutTableSchema = tableScope.table

// Add a suffix to the other versions of a hotkey, because they share its label.
const VERSIONS = [
  { field: "sybmolichotkey", suffix: "" },
  { field: "slow_sybmolichotkey", suffix: "Slow" },
  { field: "prefs_sybmolichotkey", suffix: "Prefs" },
] as const

const LABEL_PREFIX = "DO_NOT_LOCALIZE: "

const flattenElements = (table: ShortcutTable): TableElement[] =>
  table.flatMap((element) => [element, ...flattenElements(element.elements ?? [])])

const toNamedIds = (element: TableElement) => {
  const name = camelCase((element.name ?? "").replace(LABEL_PREFIX, ""))
  return VERSIONS.flatMap(({ field, suffix }) => {
    const id = element[field]
    return id === undefined ? [] : [{ name: `${name}${suffix}`, id }]
  })
}

/** Returns the ID of every hotkey in `table` by a name made from its label, in ID order. Throws when two share a name. */
export const toHotkeyIds = (table: ShortcutTable): Record<string, string> => {
  const namedIds = flattenElements(table).flatMap(toNamedIds)

  const hotkeyIds: Record<string, string> = {}
  for (const { name, id } of sortBy(namedIds, ["id"])) {
    const sameNameId = hotkeyIds[name]
    if (sameNameId !== undefined) throw new Error(`Hotkeys ${sameNameId} and ${id} are both named '${name}'`)
    hotkeyIds[name] = String(id)
  }
  return hotkeyIds
}
