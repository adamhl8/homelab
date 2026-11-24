import { describe, expect, it } from "bun:test"
import path from "node:path"
import process from "node:process"

import { type } from "arktype"
import { $ } from "bun"

const PRINT_KEY_CODES = path.join(import.meta.dir, "fixtures/print-key-codes.ts")

const keyCodesSchema = type({ "[string]": "number" })

describe.skipIf(process.platform !== "darwin")("lookUpKeyCodes", () => {
  it("should find the key that types each character without Shift", async () => {
    const keyCodes = keyCodesSchema.assert(await $`bun ${PRINT_KEY_CODES}`.json())

    // Check only the space bar's code because the other keys move between layouts.
    expect(keyCodes[" "]).toBe(49)
    expect(keyCodes["a"]).toBeNumber()
    expect(keyCodes).not.toHaveProperty("A")
  })
})
