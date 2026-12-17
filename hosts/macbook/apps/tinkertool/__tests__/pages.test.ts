import { describe, expect, it } from "bun:test"
import path from "node:path"

import bun from "bun"

import { parseCurrentVersion, parseDownloadForm, parseDownloadUrl } from "#hosts/macbook/apps/tinkertool/pages.ts"

const readFixture = async (name: string) => bun.file(path.join(import.meta.dir, "fixtures", name)).text()

const PRODUCT_PAGE = await readFixture("product.html")
const DOWNLOAD_PAGE = await readFixture("download.html")
const FORM_RESPONSE = await readFixture("form-response.html")
const FORM_ACTION = "https://www.bresink.com/download2.php?ln=1&dl=TinkerTool&MBSKey=dc9fa5aacffdab6b7cc3ef489f26b362"

describe("parseCurrentVersion", () => {
  it("should read the version under Current Version", () => {
    expect(parseCurrentVersion(PRODUCT_PAGE)).toBe("11.72")
  })

  it("should throw when the page has no current version", () => {
    expect(() => parseCurrentVersion(DOWNLOAD_PAGE)).toThrow("TinkerTool's product page has no current version")
  })
})

describe("parseDownloadForm", () => {
  it("should post the form's one-time keys to its action", () => {
    const form = parseDownloadForm(DOWNLOAD_PAGE)

    expect(form).toStrictEqual({
      action: FORM_ACTION,
      body: "Download=Download&key1=b02aea38f4f28a2bff1079844e42e881&key2=1797541591.03&key3=9b69fd9c80dc02c320e64b450aa80ba8",
    })
  })

  it("should decode an escaped ampersand in the action", () => {
    const form = parseDownloadForm('<form action="https://example.com/a?x=1&amp;y=2">')

    expect(form.action).toBe("https://example.com/a?x=1&y=2")
  })

  it("should throw when the page has no form", () => {
    expect(() => parseDownloadForm(PRODUCT_PAGE)).toThrow("TinkerTool's download page has no download form")
  })
})

describe("parseDownloadUrl", () => {
  it("should resolve the download link against the form's action", () => {
    expect(parseDownloadUrl(FORM_RESPONSE, FORM_ACTION)).toBe(
      "https://www.bresink.com/download3.php?PHPSESSID=da375e62160ca835cbe8967238d22196",
    )
  })

  it("should throw when the response has no download link", () => {
    expect(() => parseDownloadUrl(PRODUCT_PAGE, FORM_ACTION)).toThrow(
      "TinkerTool's download response has no download link",
    )
  })
})
