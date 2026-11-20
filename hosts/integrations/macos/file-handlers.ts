import { type } from "arktype"
import type { Host } from "tsinfra"

interface ObjCRef {
  readonly __objCRef: unique symbol
}

/** The parts of the JXA bridge that the scripts below use. */
interface Jxa {
  $: {
    (value: string): ObjCRef
    kLSRolesAll: number
    LSCopyDefaultRoleHandlerForContentType: (contentType: ObjCRef, role: number) => ObjCRef
    LSSetDefaultRoleHandlerForContentType: (contentType: ObjCRef, role: number, bundleId: ObjCRef) => number
  }
  ObjC: {
    import: (framework: string) => void
    castRefToObject: (ref: ObjCRef) => ObjCRef
    unwrap: (ref: ObjCRef) => unknown
  }
}

/**
 * Builds a JXA script that calls `fn` with `args` and prints its result as JSON. `fn` must be self-contained, because
 * only its own source reaches `osascript`.
 */
const toJxa = <A extends unknown[]>(fn: (jxa: Jxa, ...args: A) => unknown, ...args: A) =>
  `JSON.stringify((${fn.toString()})({ $, ObjC }, ...${JSON.stringify(args)}))`

// Pass the script through `env`, because its quotes and `$` would need escaping in the command text.
const OSASCRIPT = 'osascript -l JavaScript -e "$SCRIPT"'

// Leave out a content type with no handler, so the change shows it as `(none)`.
const getHandlers = ({ $, ObjC }: Jxa, contentTypes: string[]) => {
  ObjC.import("CoreServices")
  const handlers: Record<string, string> = {}
  for (const contentType of contentTypes) {
    // oxlint-disable-next-line new-cap -- Launch Services names its functions in PascalCase.
    const ref = $.LSCopyDefaultRoleHandlerForContentType($(contentType), $.kLSRolesAll)
    const bundleId = ObjC.unwrap(ObjC.castRefToObject(ref))
    if (typeof bundleId === "string") handlers[contentType] = bundleId
  }
  return handlers
}

// Throw on a non-zero status, because Launch Services refuses some bindings, like any app but Finder for `public.folder`.
const setHandler = ({ $, ObjC }: Jxa, contentType: string, bundleId: string) => {
  ObjC.import("CoreServices")
  // oxlint-disable-next-line new-cap -- Launch Services names its functions in PascalCase.
  const status = $.LSSetDefaultRoleHandlerForContentType($(contentType), $.kLSRolesAll, $(bundleId))
  if (status !== 0) throw new Error(`Launch Services rejected ${bundleId} for ${contentType} with status ${status}`)
}

const Handlers = type("string.json.parse").to({ "[string]": "string" })

/**
 * Sets the app that opens each content type in `handlers`, given as `{ contentType: bundleId }`. It goes through the
 * Launch Services API, because `lsd` keeps handlers in memory and overwrites edits to its plist.
 */
export const fileHandlers = async (h: Host, handlers: Record<string, string>) => {
  // Compare bundle IDs lowercased because Launch Services matches them without regard to case.
  const wanted = Object.fromEntries(
    Object.entries(handlers).map(([contentType, bundleId]) => [contentType, bundleId.toLowerCase()]),
  )

  return h.ensure("File handlers", {
    want: wanted,
    check: async ({ read }) => {
      const script = toJxa(getHandlers, Object.keys(handlers))
      const current = Handlers.assert(await read(OSASCRIPT, { env: { SCRIPT: script } }))
      return Object.fromEntries(
        Object.entries(current).map(([contentType, bundleId]) => [contentType, bundleId.toLowerCase()]),
      )
    },
    fix: async ({ exec }, { unmet }) => {
      for (const [contentType, bundleId] of Object.entries(handlers)) {
        if (!(contentType in unmet)) continue
        await exec(OSASCRIPT, { env: { SCRIPT: toJxa(setHandler, contentType, bundleId) } })
      }
    },
  })
}
