import { describe, expect, it } from "bun:test"

import { stripANSI } from "bun"

import { createProject } from "#hosts/macbook/files/pi/extensions/__tests__/create-project.ts"

const BUILD_LINE = "one  ✓ Plan  ● Build"

describe("openPi", () => {
  it("should read the whole screen while Pi is still drawing a reply", async () => {
    const { open, writeProgress } = await createProject()
    await using pi = await open()

    pi.send("/workflow start feature one")
    await pi.waitFor("● Plan")
    await writeProgress("one", [
      { name: "Plan", done: true, current: false },
      { name: "Build", done: false, current: true },
    ])
    pi.send("Hi")
    await pi.waitFor(BUILD_LINE)
    const { rows } = await pi.readRows()

    expect(stripANSI(rows.join("\n"))).toContain(BUILD_LINE)
  })
})
