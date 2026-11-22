import type { ObjCBridge, ObjCRef } from "#hosts/integrations/macos/shared/jxa.ts"

interface Float32Jxa {
  $: {
    (value: string): ObjCRef
    NSNumber: { numberWithFloat: (value: number) => ObjCRef }
    // oxlint-disable-next-line max-params - CFPreferences takes its arguments positionally
    CFPreferencesSetValue: (key: ObjCRef, value: ObjCRef, app: ObjCRef, user: ObjCRef, host: ObjCRef) => void
    CFPreferencesSynchronize: (app: ObjCRef, user: ObjCRef, host: ObjCRef) => boolean
  }
  ObjC: ObjCBridge
}

/**
 * Stores `key` in `domain` as a 32-bit float, the way the Dock stores `autohide-delay`. `defaults write -float` can't,
 * because it stores a 64-bit double.
 */
// oxlint-disable-next-line max-params - a script takes its arguments positionally through `toJxa`
export const writeFloat32 = (jxa: Float32Jxa, domain: string, key: string, value: number) => {
  const { $, ObjC } = jxa
  ObjC.bindFunction("CFPreferencesSetValue", ["void", ["id", "id", "id", "id", "id"]])
  ObjC.bindFunction("CFPreferencesSynchronize", ["bool", ["id", "id", "id"]])
  const user = $("kCFPreferencesCurrentUser")
  const host = $("kCFPreferencesAnyHost")
  // oxlint-disable-next-line new-cap - CFPreferences names its functions in PascalCase
  $.CFPreferencesSetValue($(key), $.NSNumber.numberWithFloat(value), $(domain), user, host)
  // oxlint-disable-next-line new-cap - CFPreferences names its functions in PascalCase
  $.CFPreferencesSynchronize($(domain), user, host)
}
