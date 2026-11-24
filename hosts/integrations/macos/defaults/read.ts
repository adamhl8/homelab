// oxlint-disable new-cap - CFPreferences and Foundation name their functions in PascalCase
import { scope, type } from "arktype"

import type { NSObjectRef, PreferencesJxa } from "#hosts/integrations/macos/defaults/bridge.ts"

/**
 * Values by domain, split by the host scope `CFPreferences` keeps them under: any host, or this Mac's current host,
 * which `defaults -currentHost` reads.
 */
export interface ScopedDomains<T> {
  anyHost: Record<string, T>
  currentHost: Record<string, T>
}

const storedValueScope = scope({
  storedValue: "boolean | number | string | storedValue[] | storedDict",
  storedDict: { "[string]": "storedValue" },
  storedDomains: { "[string]": "storedDict" },
  storedDefaults: { anyHost: "storedDomains", currentHost: "storedDomains" },
}).export()

/** A stored preference value as the read script prints it, with data as `{ $data: base64 }`. */
export type StoredValue = typeof storedValueScope.storedValue.infer

export type StoredDict = typeof storedValueScope.storedDict.infer

/** What the read script prints: each domain's stored values by key, leaving out an unset key. */
export type StoredDefaults = typeof storedValueScope.storedDefaults.infer

export const storedDefaultsSchema = type("string.json.parse").to(storedValueScope.storedDefaults)

/**
 * Reads each domain's keys in `keys` from both host scopes, and returns the set ones by domain and key. Reading the
 * other scope too lets the check spot a key that's set only where it isn't declared.
 */
export const readPreferences = (jxa: PreferencesJxa, keys: ScopedDomains<string[]>) => {
  const { $, ObjC } = jxa
  ObjC.bindFunction("CFPreferencesCopyValue", ["id", ["id", "id", "id", "id"]])
  ObjC.bindFunction("CFNumberGetType", ["long", ["id"]])
  // Pass the constants by name because each CFPreferences constant is a string equal to its own name.
  const user = $("kCFPreferencesCurrentUser")
  const toHost = (isCurrentHost: boolean) => $(isCurrentHost ? "kCFPreferencesCurrentHost" : "kCFPreferencesAnyHost")
  // Address a sandboxed app by its container's plist path, because CFPreferences only looks in ~/Library/Preferences.
  const toContainerPlist = (domain: string) => {
    const homeDirectory = $.NSHomeDirectory().js
    const containerPreferences = `${homeDirectory}/Library/Containers/${domain}/Data/Library/Preferences`
    const hasContainer = $.NSFileManager.defaultManager.fileExistsAtPath($(containerPreferences))
    return hasContainer ? `${containerPreferences}/${domain}` : undefined
  }

  // Match `kCFNumberFloat32Type` and `kCFNumberFloatType`, the two 32-bit float types.
  const float32Types = new Set([5, 12])
  // Print a 32-bit float at its own precision, because widening it to a double adds digits, like 0.2 -> 0.20000000298023224.
  // Nine significant digits always round-trip a 32-bit float.
  // oxlint-disable-next-line unicorn/consistent-function-scoping - only this function's source reaches `osascript`
  const toShortestFloat32 = (value: number) => {
    for (let digits = 1; digits < 9; digits++) {
      const candidate = Number(value.toPrecision(digits))
      if (Math.fround(candidate) === value) return candidate
    }
    return Number(value.toPrecision(9))
  }

  // Keep this converter here, not shared, because only this function's source reaches `osascript`.
  const toStored = (object: NSObjectRef): unknown => {
    if (object.isKindOfClass($.NSNumber)) {
      const unwrapped = ObjC.deepUnwrap(object)
      if (typeof unwrapped !== "number") return unwrapped
      const numberType = Number($.CFNumberGetType(object))
      return float32Types.has(numberType) ? toShortestFloat32(unwrapped) : unwrapped
    }
    if (object.isKindOfClass($.NSData)) return { $data: object.base64EncodedStringWithOptions(0).js }
    if (object.isKindOfClass($.NSDictionary)) {
      const dict: Record<string, unknown> = {}
      const dictKeys = object.allKeys
      for (let index = 0; index < Number(dictKeys.count); index++) {
        const dictKey = dictKeys.objectAtIndex(index)
        dict[dictKey.js] = toStored(object.objectForKey(dictKey))
      }
      return dict
    }
    if (object.isKindOfClass($.NSArray))
      return Array.from({ length: Number(object.count) }, (_, index) => toStored(object.objectAtIndex(index)))
    return ObjC.deepUnwrap(object)
  }

  const domains = new Set([...Object.keys(keys.anyHost), ...Object.keys(keys.currentHost)])

  const readDomains = (isCurrentHost: boolean) => {
    const host = toHost(isCurrentHost)
    const storedDomains: Record<string, Record<string, unknown>> = {}
    for (const domain of domains) {
      const containerPlist = toContainerPlist(domain)
      if (isCurrentHost && containerPlist !== undefined) {
        // Refuse because CFPreferences ignores the host for a plist path, so the value would land in the app's normal plist.
        if (Object.hasOwn(keys.currentHost, domain))
          throw new Error(`Current host defaults for sandboxed app '${domain}' aren't supported`)
        // Skip the other-scope read, because it would read the app's normal plist again.
        continue
      }
      const applicationId = domain === "NSGlobalDomain" ? "kCFPreferencesAnyApplication" : (containerPlist ?? domain)
      const application = $(applicationId)
      const keyNames = new Set([...(keys.anyHost[domain] ?? []), ...(keys.currentHost[domain] ?? [])])
      const storedKeys: Record<string, unknown> = {}
      for (const keyName of keyNames) {
        const value = $.CFPreferencesCopyValue($(keyName), application, user, host)
        if (!value.isNil()) storedKeys[keyName] = toStored(value)
      }
      storedDomains[domain] = storedKeys
    }
    return storedDomains
  }

  return { anyHost: readDomains(false), currentHost: readDomains(true) }
}
