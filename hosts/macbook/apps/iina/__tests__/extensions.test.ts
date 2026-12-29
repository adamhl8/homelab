import { describe, expect, it } from "bun:test"

import { toIinaExtensions } from "#hosts/macbook/apps/iina/extensions.ts"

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
