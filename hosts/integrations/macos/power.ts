import { pick } from "es-toolkit"
import type { Host } from "tsinfra"

type PowerSettings = Partial<Record<PowerSource, PowerValues>>
type PowerValues = Record<string, number>

const SOURCES = ["ac", "battery"] as const
type PowerSource = (typeof SOURCES)[number]

/** A declared setting that `power` skips, because this Mac's `pmset` doesn't report it. */
interface SkippedSetting {
  source: PowerSource
  key: string
  reason: SkipReason
}

/** Why a setting is skipped: this Mac has no such power source, or `pmset` doesn't report the key under one it has. */
type SkipReason = "noSource" | "unreported"

interface SkipRules {
  level: keyof Host["log"]
  toMessage: (setting: SkippedSetting) => string
}

const SOURCE_FLAGS: Record<PowerSource, string> = { ac: "-c", battery: "-b" }
const SOURCE_HEADERS: Record<string, PowerSource> = { "AC Power:": "ac", "Battery Power:": "battery" }
// Matches a setting line of `pmset -g custom`, like ` displaysleep         10`.
// It skips a line like `Sleep On Power Button 1`, because that label isn't a `pmset` argument.
const SETTING_LINE = /^ (?<key>\S+)\s+(?<value>\S+)$/v

// Turns `pmset -g custom` output into settings by power source.
const parsePmset = (output: string): PowerSettings => {
  const settings: PowerSettings = {}
  let source: PowerSource | undefined
  for (const line of output.split("\n")) {
    source = SOURCE_HEADERS[line.trim()] ?? source
    const { key, value } = SETTING_LINE.exec(line)?.groups ?? {}
    if (source && key && value) (settings[source] ??= {})[key] = Number(value)
  }
  return settings
}

// Log a missing source as info, because a Mac without a battery is expected.
// Log an unreported key as a warning, because it's usually a typo.
const SKIP_RULES: Record<SkipReason, SkipRules> = {
  noSource: {
    level: "info",
    toMessage: ({ source, key }) => `This Mac has no '${source}' power source, so '${key}' under it isn't set`,
  },
  unreported: {
    level: "warn",
    toMessage: ({ source, key }) => `'${key}' under '${source}' isn't a setting pmset reports, so it isn't set`,
  },
}

// Keeps each source's settings that `keys` also has, and drops a source with none left.
const pickSettings = (settings: PowerSettings, keys: PowerSettings): PowerSettings => {
  const picked: PowerSettings = {}
  for (const source of SOURCES) {
    const keyNames = Object.keys(keys[source] ?? {})
    const values = pick(settings[source] ?? {}, keyNames)
    if (Object.keys(values).length > 0) picked[source] = values
  }
  return picked
}

// Returns each setting in `settings` that `supported` doesn't have, which `pickSettings` drops.
const toSkippedSettings = (settings: PowerSettings, supported: PowerSettings): SkippedSetting[] =>
  SOURCES.flatMap((source) => {
    const supportedValues = supported[source]
    const reason = supportedValues === undefined ? "noSource" : "unreported"
    return Object.keys(settings[source] ?? {})
      .filter((key) => supportedValues === undefined || !Object.hasOwn(supportedValues, key))
      .map((key): SkippedSetting => ({ source, key, reason }))
  })

/**
 * Sets `pmset` settings for each power source, like `{ ac: { sleep: 0 }, battery: { displaysleep: 2 } }`. It skips
 * settings this Mac doesn't report, like battery settings on a Mac without a battery, and logs each one it skips.
 */
export const power = async (h: Host, settings: PowerSettings) => {
  // Read the supported settings first, because `pmset` exits 0 for a setting the hardware can't hold and saves nothing.
  const supported = parsePmset(await h.read("pmset -g custom"))
  const want = pickSettings(settings, supported)
  for (const skipped of toSkippedSettings(settings, supported)) {
    const { level, toMessage } = SKIP_RULES[skipped.reason]
    h.log[level](toMessage(skipped))
  }

  return h.ensure("Power settings", {
    want,
    check: async ({ read }) => {
      const pmsetOutput = await read("pmset -g custom")
      const current = parsePmset(pmsetOutput)
      // Keep only the managed keys, because `pmset` reports every setting.
      return pickSettings(current, want)
    },
    fix: async ({ exec }, { unmet }) => {
      for (const source of SOURCES) {
        const args = Object.entries(unmet[source] ?? {}).map(([key, value]) => `${key} ${value}`)
        if (args.length > 0) await exec(`sudo pmset ${SOURCE_FLAGS[source]} ${args.join(" ")}`)
      }
    },
  })
}
