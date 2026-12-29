import { describe, expect, it } from "bun:test"

import { toKekaExtensions } from "#hosts/macbook/apps/keka/extensions.ts"

describe("toKekaExtensions", () => {
  it("should keep the extensions Keka ranks as default or owner, once each", () => {
    const documentTypes = [
      { LSHandlerRank: "Default", CFBundleTypeExtensions: ["zip", "ZIP"] },
      { LSHandlerRank: "Owner", CFBundleTypeExtensions: ["kekaextraction"] },
      { LSHandlerRank: "Alternate", CFBundleTypeExtensions: ["iso"] },
      { CFBundleTypeExtensions: ["unranked"] },
    ]

    expect(toKekaExtensions(documentTypes)).toStrictEqual(["zip", "kekaextraction"])
  })

  it("should skip an entry with no extensions", () => {
    expect(toKekaExtensions([{ LSHandlerRank: "Default", LSItemContentTypes: ["public.data"] }])).toStrictEqual([])
  })
})
