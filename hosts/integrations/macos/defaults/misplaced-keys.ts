import type { ScopedDomains, StoredDefaults } from "#hosts/integrations/macos/defaults/read.ts"
import type { MacosDefaults } from "#hosts/integrations/macos/defaults/value.ts"
import { toScopedDomains } from "#hosts/integrations/macos/defaults/value.ts"

type HostScope = keyof ScopedDomains<unknown>

/** A key that's unset in the host scope it's declared in, but set in the other one. */
export interface MisplacedKey {
  domain: string
  key: string
  /** The host scope `settings` declares the key in. */
  scope: HostScope
}

interface ScopeRules {
  otherScope: HostScope
  hint: string
}

const SCOPE_RULES: Record<HostScope, ScopeRules> = {
  anyHost: {
    otherScope: "currentHost",
    hint: "is set only with -currentHost, so it probably belongs under currentHost",
  },
  currentHost: {
    otherScope: "anyHost",
    hint: "is set only without -currentHost, so it probably doesn't belong under currentHost",
  },
}

const HOST_SCOPES = ["anyHost", "currentHost"] as const satisfies HostScope[]

/**
 * Returns each key that's unset in the host scope `settings` declares it in but set in the other one, because that
 * usually means it's declared in the wrong scope. A key set in both scopes isn't one, because some settings live in
 * both.
 */
export const toMisplacedKeys = (settings: MacosDefaults, stored: StoredDefaults): MisplacedKey[] => {
  const scopedSettings = toScopedDomains(settings)
  return HOST_SCOPES.flatMap((scope) => {
    const storedHere = stored[scope]
    const storedElsewhere = stored[SCOPE_RULES[scope].otherScope]
    return Object.entries(scopedSettings[scope]).flatMap(([domain, values]) =>
      Object.keys(values)
        .filter((key) => storedHere[domain]?.[key] === undefined && storedElsewhere[domain]?.[key] !== undefined)
        .map((key) => ({ domain, key, scope })),
    )
  })
}

/** Formats `misplacedKey` as a warning that says which host scope it probably belongs in. */
export const formatMisplacedKey = (misplacedKey: MisplacedKey) => {
  const { domain, key, scope } = misplacedKey
  return `'${key}' in '${domain}' ${SCOPE_RULES[scope].hint}`
}
