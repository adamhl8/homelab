import { describe, expect, it } from "bun:test"
import path from "node:path"

import { makeTempDir } from "@adamhl8/configs/test"
import bun, { sleep, stripANSI } from "bun"

import { openPi } from "#hosts/macbook/files/pi/extensions/__tests__/open-pi.ts"

const SEPARATOR_PATH = path.join(import.meta.dir, "../separator.ts")

/** The terminal's answer to one question from Pi, with `#24273a` as its background. */
const ANSWER = "\u001B]11;rgb:24/27/3a\u0007\u001B[?62c"
/** A delay longer than the separator's `COLOR_QUERY_TIMEOUT_MS`. */
const LATE_MS = 300

/** A line whose characters each have a color of their own. The input's border has one color for the whole row. */
// oxlint-disable-next-line no-control-regex regexp/hexadecimal-escape regexp/unicode-escape - Colors are escape sequences, and `unicorn/no-hex-escape` bans the `\x1B` that `regexp/hexadecimal-escape` wants
const FADING_LINE = /(?:\u001B\[38;2;[\d;]+m─\u001B\[39m){2,}\u001B\[0m/v
const COLORS = /38;2;(?<color>[\d;]+)m/gv

const getColors = (line = "") => Array.from(line.matchAll(COLORS), (match) => match.groups?.["color"])

const openWithSeparator = async () => {
  const dir = await makeTempDir()
  await bun.write(path.join(dir, "settings.json"), JSON.stringify({ theme: "dark" }))
  return openPi({ extensionPaths: [SEPARATOR_PATH], agentDir: dir, cwd: dir })
}

describe("separator", () => {
  it("should draw a plain line above the input when the terminal doesn't answer", async () => {
    await using pi = await openWithSeparator()
    await sleep(LATE_MS)

    const { columns, rows } = await pi.readRows()
    // Leave out the footer's two rows and the cursor move at the end.
    const separatorAndInputRows = rows.slice(-8, -3)
    const texts = separatorAndInputRows.map((row) => stripANSI(row).trimEnd())
    const [line, , border] = separatorAndInputRows
    const fullLine = "─".repeat(columns)

    expect(texts).toStrictEqual([fullLine, "", fullLine, "", fullLine])
    expect(getColors(line)).toStrictEqual(["118;129;134"])
    expect(getColors(border)).toStrictEqual(["108;118;123"])
  })

  it.each([
    ["right away", 0],
    ["late", LATE_MS],
  ])("should fade into the terminal's background when it answers %s", async (_case, delay) => {
    await using pi = await openWithSeparator()

    // Answer Pi's own two questions first, because Pi draws everything again after the one about colors.
    pi.write(ANSWER.repeat(2))
    await sleep(delay)
    const { columns } = await pi.readRows()
    pi.write(ANSWER)

    const colors = getColors(await pi.waitForMatch(FADING_LINE))
    const middle = (columns - 1) / 2
    const positions = [0, middle / 3, middle, (middle * 5) / 3, columns - 1]

    expect(colors).toHaveLength(columns)
    expect(positions.map((position) => colors[position])).toStrictEqual([
      "62;62;89",
      "80;77;110",
      "115;107;152",
      "80;77;110",
      "62;62;89",
    ])
  })
})
