import { type } from "arktype"
import type { Host } from "tsinfra"

import type { ObjCBridge, ObjCRef } from "#hosts/integrations/macos/shared/jxa.ts"
import { OSASCRIPT, toJxa } from "#hosts/integrations/macos/shared/jxa.ts"

/** The parts of the JXA bridge that the Launch Services scripts below use. */
interface LaunchServicesJxa {
  $: {
    (value: string): ObjCRef
    kLSRolesAll: number
    LSCopyDefaultRoleHandlerForContentType: (contentType: ObjCRef, role: number) => ObjCRef
    LSSetDefaultRoleHandlerForContentType: (contentType: ObjCRef, role: number, bundleId: ObjCRef) => number
  }
  ObjC: ObjCBridge
}

// Leave out a content type with no handler, so the change shows it as `(none)`.
const getHandlers = (jxa: LaunchServicesJxa, contentTypes: string[]) => {
  const { $, ObjC } = jxa
  ObjC.import("CoreServices")
  const handlers: Record<string, string> = {}
  for (const contentType of contentTypes) {
    // oxlint-disable-next-line new-cap - Launch Services names its functions in PascalCase
    const handlerRef = $.LSCopyDefaultRoleHandlerForContentType($(contentType), $.kLSRolesAll)
    const handlerObject = ObjC.castRefToObject(handlerRef)
    const bundleId = ObjC.unwrap(handlerObject)
    if (typeof bundleId === "string") handlers[contentType] = bundleId
  }
  return handlers
}

// Throw on a non-zero status, because Launch Services refuses some bindings, like any app but Finder for `public.folder`.
const setHandler = (jxa: LaunchServicesJxa, contentType: string, bundleId: string) => {
  const { $, ObjC } = jxa
  ObjC.import("CoreServices")
  // oxlint-disable-next-line new-cap - Launch Services names its functions in PascalCase
  const status = $.LSSetDefaultRoleHandlerForContentType($(contentType), $.kLSRolesAll, $(bundleId))
  if (status !== 0) throw new Error(`Launch Services rejected '${bundleId}' for '${contentType}' with status ${status}`)
}

const handlersSchema = type("string.json.parse").to({ "[string]": "string" })

// Compare bundle IDs lowercased because Launch Services matches them without regard to case.
const toLowercaseBundleIds = (handlers: Record<string, string>) =>
  Object.fromEntries(Object.entries(handlers).map(([contentType, bundleId]) => [contentType, bundleId.toLowerCase()]))

/**
 * Sets the app that opens each content type in `handlers`, given as `{ contentType: bundleId }`. It goes through the
 * Launch Services API, because `lsd` keeps handlers in memory and overwrites edits to its plist.
 */
export const fileHandlers = async (h: Host, handlers: Record<string, string>) => {
  const want = toLowercaseBundleIds(handlers)

  return h.ensure("File handlers", {
    want,
    check: async ({ read }) => {
      const script = toJxa(getHandlers, Object.keys(handlers))
      const output = await read(OSASCRIPT, { env: { SCRIPT: script } })
      const validHandlers = handlersSchema.assert(output)
      return toLowercaseBundleIds(validHandlers)
    },
    fix: async ({ exec }, { unmet }) => {
      // Set the bundle ID as `handlers` gives it, because `unmet` holds the lowercased one.
      for (const contentType of Object.keys(unmet)) {
        const bundleId = handlers[contentType]
        if (bundleId === undefined) continue
        const script = toJxa(setHandler, contentType, bundleId)
        await exec(OSASCRIPT, { env: { SCRIPT: script } })
      }
    },
  })
}
