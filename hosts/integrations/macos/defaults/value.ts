import { Buffer } from "node:buffer"

import type { Hotkeys } from "#hosts/integrations/macos/defaults/hotkeys.ts"
import type { ScopedDomains, StoredDefaults, StoredDict, StoredValue } from "#hosts/integrations/macos/defaults/read.ts"

/** The defaults to set, plus the macOS hotkeys. */
export interface MacosDefaults extends PlainDefaults {
  /** Use this instead of `com.apple.symbolichotkeys`, except for a hotkey it can't express. */
  hotkeys?: Hotkeys
}

/**
 * The defaults to set, given as `{ domain: { key: value } }`. The ones under `currentHost` are what `defaults
 * -currentHost` reads, because they belong to this Mac's hardware.
 */
export interface PlainDefaults extends DomainDefaults {
  currentHost?: DomainDefaults
}

export type DomainDefaults = Record<string, Record<string, DefaultsValue>>

/**
 * What to set a defaults key to. A dict merges into the stored one at every level, `null` removes the key, and
 * everything else replaces what's stored.
 */
export type DefaultsValue = DefaultsScalar | DefaultsItem[] | DefaultsDict | null

export interface DefaultsDict {
  [key: string]: DefaultsValue
}

/** A value inside an array. It can't be `null`, because an array is replaced whole. */
export type DefaultsItem = DefaultsScalar | DefaultsItem[] | DefaultsItemDict

interface DefaultsItemDict {
  [key: string]: DefaultsItem
}

type DefaultsScalar = boolean | number | string | DefaultsData

declare const dataBrand: unique symbol

/** Binary data as base64, made with `data`. */
export interface DefaultsData {
  readonly $data: string
  readonly [dataBrand]: true
}

const WHITESPACE = /\s/gv

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

// Match the read script's encoding of data, which is a dict with only a `$data` string.
const isData = (value: unknown) =>
  isPlainObject(value) && Object.keys(value).length === 1 && typeof value["$data"] === "string"

// Keep this in step with `isDict` in the write script, which merges the same dicts this narrows.
const isDict = (value: DefaultsValue): value is DefaultsDict => isPlainObject(value) && !isData(value)

const isStoredDict = (value: StoredValue): value is StoredDict => isPlainObject(value) && !isData(value)

/**
 * Marks `base64` as binary data, so it's written as data rather than as a string or a dict. Drops whitespace, because
 * `defaults export` wraps data across lines. Throws on anything that isn't canonical base64, because the write script
 * would turn it into nothing and leave the key unset.
 *
 * @public
 */
export const data = (base64: string): DefaultsData => {
  const compactBase64 = base64.replaceAll(WHITESPACE, "")
  const isCanonical = Buffer.from(compactBase64, "base64").toString("base64") === compactBase64
  if (!isCanonical) throw new Error(`Invalid base64 data '${base64}'`)
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion - the brand exists only in the type
  return { $data: compactBase64 } as DefaultsData
}

/** Splits `settings` by host scope. */
export const toScopedDomains = (settings: PlainDefaults): ScopedDomains<Record<string, DefaultsValue>> => {
  const { currentHost = {}, ...anyHost } = settings
  return { anyHost, currentHost }
}

const toKeyNames = (domains: DomainDefaults) =>
  Object.fromEntries(Object.entries(domains).map(([domain, values]) => [domain, Object.keys(values)]))

/** Returns each domain's key names, which the read script reads. */
export const toReadKeys = (settings: PlainDefaults): ScopedDomains<string[]> => {
  const { anyHost, currentHost } = toScopedDomains(settings)
  return { anyHost: toKeyNames(anyHost), currentHost: toKeyNames(currentHost) }
}

// Keep only a wanted dict's keys, because a dict merges and its unlisted entries aren't managed.
const toCheckedDict = (wanted: DefaultsDict, stored: StoredDict): DefaultsDict => {
  const checked: DefaultsDict = {}
  for (const [key, value] of Object.entries(wanted)) {
    const storedValue = stored[key]
    if (value === null) {
      // oxlint-disable-next-line unicorn/no-null - a removal is wanted as `null`, so an unset key is reported as one
      checked[key] = storedValue ?? null
    } else if (isDict(value) && (storedValue === undefined || isStoredDict(storedValue))) {
      const checkedDict = toCheckedDict(value, storedValue ?? {})
      // Report an unset dict only for its removals, because they're already done.
      const hasEntries = Object.keys(checkedDict).length > 0
      if (storedValue !== undefined || hasEntries) checked[key] = checkedDict
    } else if (storedValue !== undefined) checked[key] = storedValue
  }
  return checked
}

const toCheckedDomains = (wanted: DomainDefaults, stored: StoredDefaults["anyHost"]) =>
  Object.fromEntries(
    Object.entries(wanted).map(([domain, values]) => [domain, toCheckedDict(values, stored[domain] ?? {})]),
  )

/**
 * Returns what the check reports, in the shape of `settings`: each set key's stored value, with a stored dict narrowed
 * to the wanted dict's keys, and `null` for an unset key that's wanted removed.
 */
export const toCheckRecord = (settings: PlainDefaults, stored: StoredDefaults): PlainDefaults => {
  const { anyHost, currentHost } = toScopedDomains(settings)
  const checked = toCheckedDomains(anyHost, stored.anyHost)
  if (settings.currentHost === undefined) return checked
  return { ...checked, currentHost: toCheckedDomains(currentHost, stored.currentHost) }
}
