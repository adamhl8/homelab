import { describe, expect, it } from "bun:test"

import { toIinaExtensions, toKekaExtensions } from "#hosts/macbook/macos/file-handlers/rules.ts"

describe("toIinaExtensions", () => {
  it("should keep the extensions of imported types that are movies or audio", () => {
    const importedTypes = [
      { UTTypeConformsTo: ["public.movie"], UTTypeTagSpecification: { "public.filename-extension": ["mkv", "MK3D"] } },
      { UTTypeConformsTo: "public.audio", UTTypeTagSpecification: { "public.filename-extension": "ape" } },
      { UTTypeConformsTo: ["public.image"], UTTypeTagSpecification: { "public.filename-extension": ["gif"] } },
      { UTTypeConformsTo: ["public.text"], UTTypeTagSpecification: { "public.filename-extension": ["srt"] } },
    ]

    expect(toIinaExtensions(importedTypes)).toStrictEqual(["mkv", "mk3d", "ape"])
  })

  it("should skip a type with no extensions", () => {
    expect(toIinaExtensions([{ UTTypeConformsTo: ["public.movie"] }])).toStrictEqual([])
  })

  it("should refuse a list of types in another shape", () => {
    expect(() => toIinaExtensions([{ UTTypeConformsTo: 1 }])).toThrow()
  })
})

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
