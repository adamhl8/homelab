// Matches the version under "Current Version" on the product page, like `<p>11.72 released November 2, 2026</p>`.
const CURRENT_VERSION = /<h2>Current Version<\/h2>\s*<p>(?<version>\S+) released/v
// Matches the download form, whose `action` holds a one-time key.
const FORM_ACTION = /<form action="(?<action>[^"]+)"/v
// Matches each hidden one-time key the form posts, like `<input value="e45e..." id="key1" ...>`.
const FORM_KEY = /<input\s+value="(?<value>[^"]*)"\s+id="(?<name>key\d)"/gv
// Matches the link the form's response page points at, which serves the `.dmg`.
const DOWNLOAD_PATH = /href="(?<path>download3\.php\?PHPSESSID=[^"]+)"/v

/** The request that the download page's form sends to start a download. */
interface DownloadForm {
  action: string
  body: string
}

/** Returns the current TinkerTool version from its product page. */
export const parseCurrentVersion = (productPage: string) => {
  const version = CURRENT_VERSION.exec(productPage)?.groups?.["version"]
  if (version === undefined) throw new Error("TinkerTool's product page has no current version")
  return version
}

/** Returns the form request that starts a download, from the download page's one-time keys. */
export const parseDownloadForm = (downloadPage: string): DownloadForm => {
  const action = FORM_ACTION.exec(downloadPage)?.groups?.["action"]
  if (action === undefined) throw new Error("TinkerTool's download page has no download form")
  const keys = [...downloadPage.matchAll(FORM_KEY)].flatMap(({ groups }): [name: string, value: string][] => {
    const { name, value } = groups ?? {}
    return name !== undefined && value !== undefined ? [[name, value]] : []
  })
  const body = new URLSearchParams([["Download", "Download"], ...keys]).toString()
  return { action: action.replaceAll("&amp;", "&"), body }
}

/** Returns the URL of the `.dmg`, from the page the download form responds with. */
export const parseDownloadUrl = (formResponse: string, formAction: string) => {
  const downloadPath = DOWNLOAD_PATH.exec(formResponse)?.groups?.["path"]
  if (downloadPath === undefined) throw new Error("TinkerTool's download response has no download link")
  return new URL(downloadPath, formAction).href
}
