import { pick } from "es-toolkit"
import type { Host } from "tsinfra"

type PowerSettings = Partial<Record<PowerSource, PowerValues>>
type PowerValues = Record<string, number>

const SOURCES = ["ac", "battery"] as const
type PowerSource = (typeof SOURCES)[number]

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

/**
 * Sets `pmset` settings for each power source, like `{ ac: { sleep: 0 }, battery: { displaysleep: 2 } }`. It skips
 * settings this Mac doesn't report, like battery settings on a Mac without a battery.
 */
export const power = async (h: Host, settings: PowerSettings) => {
  // Read the supported settings first, because `pmset` exits 0 for a setting the hardware can't hold and saves nothing.
  const supported = parsePmset(await h.read("pmset -g custom"))
  const want = pickSettings(settings, supported)

  return h.ensure("Power settings", {
    want,
    check: async ({ read }) => {
      const pmsetOutput = await read("pmset -g custom")
      const current = parsePmset(pmsetOutput)
      // Keep only the managed keys, because `pmset` reports every setting.
      return pickSettings(current, want)
    },
    // Write only the drifted keys, because `unmet` holds every wanted key of a drifted source.
    fix: async ({ exec }, { unmet, changed }) => {
      for (const source of SOURCES) {
        const got = changed[source]?.got ?? {}
        const args = Object.entries(unmet[source] ?? {})
          .filter(([key, value]) => got[key] !== value)
          .map(([key, value]) => `${key} ${value}`)
        if (args.length > 0) await exec(`sudo pmset ${SOURCE_FLAGS[source]} ${args.join(" ")}`)
      }
    },
  })
}
