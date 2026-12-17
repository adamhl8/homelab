import type { Host } from "tsinfra"

import { installAppFromDmg } from "#hosts/lib/dmg.ts"
import { parseCurrentVersion, parseDownloadForm, parseDownloadUrl } from "#hosts/macbook/apps/tinkertool/pages.ts"

const PRODUCT_URL = "https://www.bresink.com/osx/TinkerTool.html"
const DOWNLOAD_URL = "https://www.bresink.com/osx/0TinkerTool/download.php"
const INFO_PLIST = "/Applications/TinkerTool.app/Contents/Info.plist"

/**
 * Keeps TinkerTool on the version its product page lists. There's no cask, and the download page hands out one-time
 * keys, so the fix fills in its form.
 */
export const installTinkerTool = async (h: Host) => {
  const productPage = await h.read(`curl -fsSL ${PRODUCT_URL}`)
  const currentVersion = parseCurrentVersion(productPage)

  return h.ensure("TinkerTool", {
    want: currentVersion,
    // Use `inspect`, because `plutil` exits 1 when TinkerTool isn't installed.
    check: async ({ inspect }) => {
      const { stdout } = await inspect(`plutil -extract CFBundleShortVersionString raw ${INFO_PLIST}`)
      return stdout
    },
    fix: async ({ exec }) => {
      const downloadPage = await exec(`curl -fsSL ${DOWNLOAD_URL}`)
      const { action, body } = parseDownloadForm(downloadPage)
      const formResponse = await exec('curl -fsSL -X POST --data-raw "$BODY" "$ACTION"', {
        env: { ACTION: action, BODY: body },
      })
      const dmgUrl = parseDownloadUrl(formResponse, action)
      await installAppFromDmg(exec, dmgUrl, "TinkerTool")
    },
  })
}
