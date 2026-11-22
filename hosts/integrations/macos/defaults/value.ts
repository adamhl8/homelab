import { Buffer } from "node:buffer"

import { deepEquals } from "bun"

import type { ScopedDomains, StoredDefaults, StoredValue } from "#hosts/integrations/macos/defaults/read.ts"

/**
 * The defaults to set, given as `{ domain: { key: value } }`. The ones under `currentHost` are what `defaults
 * -currentHost` reads, because they belong to this Mac's hardware.
 */
export interface MacosDefaults extends DomainDefaults {
  currentHost?: DomainDefaults
}

type DomainDefaults = Record<string, Record<string, DefaultsValue>>

/** A value a defaults key can hold. A dict merges into the stored one, and everything else replaces it. */
export type DefaultsValue = boolean | number | string | DefaultsData | DefaultsValue[] | DefaultsDict

export interface DefaultsDict {
  [key: string]: DefaultsValue
}

declare const dataBrand: unique symbol

/** Binary data as base64, made with `data`. */
export interface DefaultsData {
  readonly $data: string
  readonly [dataBrand]: true
}

/** The fix's `changed` from tsinfra, of which only each changed key's checked value is read. */
type ChangedKeys = Record<string, { got: unknown }>

const WHITESPACE = /\s/gv

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

// Match the read script's encoding of data, which is a dict with only a `$data` string.
const isData = (value: unknown) =>
  isPlainObject(value) && Object.keys(value).length === 1 && typeof value["$data"] === "string"

// Keep this in step with `isDict` in the write script, which merges the same dicts this narrows.
const isDict = (value: DefaultsValue | StoredValue): value is DefaultsDict => isPlainObject(value) && !isData(value)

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

const toScopedDomains = (settings: MacosDefaults): ScopedDomains<Record<string, DefaultsValue>> => {
  const { currentHost = {}, ...anyHost } = settings
  return { anyHost, currentHost }
}

const toKeyNames = (domains: DomainDefaults) =>
  Object.fromEntries(Object.entries(domains).map(([domain, values]) => [domain, Object.keys(values)]))

/** Returns each domain's key names, which the read script reads. */
export const toReadKeys = (settings: MacosDefaults): ScopedDomains<string[]> => {
  const { anyHost, currentHost } = toScopedDomains(settings)
  return { anyHost: toKeyNames(anyHost), currentHost: toKeyNames(currentHost) }
}

// Keep only the wanted dict's keys, because a dict merges and its unlisted entries aren't managed.
const narrowToWanted = (storedValue: StoredValue, wanted: DefaultsValue): StoredValue => {
  if (!isDict(wanted) || !isDict(storedValue)) return storedValue
  return Object.fromEntries(Object.entries(storedValue).filter(([key]) => Object.hasOwn(wanted, key)))
}

const toCheckedValues = (wanted: Record<string, DefaultsValue>, stored: Record<string, StoredValue>) =>
  Object.fromEntries(
    Object.entries(wanted).flatMap(([key, value]) => {
      const storedValue = stored[key]
      return storedValue === undefined ? [] : [[key, narrowToWanted(storedValue, value)]]
    }),
  )

const toCheckedDomains = (wanted: DomainDefaults, stored: StoredDefaults["anyHost"]) =>
  Object.fromEntries(
    Object.entries(wanted).map(([domain, values]) => [domain, toCheckedValues(values, stored[domain] ?? {})]),
  )

/**
 * Returns what the check reports, in the shape of `settings`: each set key's stored value, with a stored dict narrowed
 * to the wanted dict's keys. Every wanted domain stays, even with nothing set, so a drifted domain is always in
 * tsinfra's `changed`, which `toDriftedKeys` reads.
 */
export const toCheckRecord = (settings: MacosDefaults, stored: StoredDefaults): MacosDefaults => {
  const { anyHost, currentHost } = toScopedDomains(settings)
  const checked = toCheckedDomains(anyHost, stored.anyHost)
  if (settings.currentHost === undefined) return checked
  return { ...checked, currentHost: toCheckedDomains(currentHost, stored.currentHost) }
}

const toDriftedDomains = (wanted: DomainDefaults, got: Record<string, unknown>): DomainDefaults =>
  Object.fromEntries(
    Object.entries(wanted).flatMap(([domain, values]) => {
      if (!Object.hasOwn(got, domain)) return []
      const gotDomain = got[domain]
      const gotValues = isPlainObject(gotDomain) ? gotDomain : {}
      const driftedValues = Object.fromEntries(
        Object.entries(values).filter(([key, value]) => !deepEquals(gotValues[key], value)),
      )
      return Object.keys(driftedValues).length === 0 ? [] : [[domain, driftedValues]]
    }),
  )

/**
 * Returns the keys to write: each wanted key whose checked value in `changed` differs from it. tsinfra hands the fix a
 * drifted domain whole, so this finds its keys again with `deepEquals`. If that ever disagreed with tsinfra, a key
 * would go unwritten and tsinfra's check after the fix would fail the step.
 */
export const toDriftedKeys = (
  settings: MacosDefaults,
  changed: ChangedKeys,
): ScopedDomains<Record<string, DefaultsValue>> => {
  const { anyHost, currentHost } = toScopedDomains(settings)
  const got = Object.fromEntries(Object.entries(changed).map(([key, values]) => [key, values.got]))
  const gotCurrentHost = got["currentHost"]
  const gotCurrentHostDomains = isPlainObject(gotCurrentHost) ? gotCurrentHost : {}
  return {
    anyHost: toDriftedDomains(anyHost, got),
    currentHost: toDriftedDomains(currentHost, gotCurrentHostDomains),
  }
}
