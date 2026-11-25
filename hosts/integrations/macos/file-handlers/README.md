# fileHandlers

Sets which app opens each file extension on a Mac. Call it once per host.

```ts
import { fileHandlers } from "#hosts/integrations/macos/file-handlers.ts"

await fileHandlers(
  h,
  {
    "/Applications/Keka.app": ["zip", "7z", "rar"],
    "/System/Applications/Preview.app": ["pdf"],
  },
  { needs: [brew] },
)
```

- **Give the path to the app**, then its extensions without dots.
- **Pass the step that installs the apps as `needs`.** On a fresh Mac the plan then waits for it. Without `needs`, the
  plan fails on an app that isn't installed yet.
- **List only what another app would open.** An app usually gets a type by itself when no other app claims it.
- **macOS asks before each change.** Apply sends every change at once, then waits up to 5 minutes for you to agree in
  macOS's prompts. Nothing can agree for you. One prompt can cover more than one extension. The step fails and lists
  what's left when time runs out, and also when you choose to keep the current app.
- **The plan fails** when an app isn't installed, an extension is listed under two apps, or macOS doesn't know the
  extension.

## Extensions and types

macOS gives each extension one content type, and an app opens types. So listing an extension sets the app for its type.

- **Extensions that share a type move together.** `jpg` and `jpeg` are the same type, so they can't be listed under
  different apps.
- **macOS goes by the extension, not by what's inside the file.** A TypeScript file and an MPEG video can both end in
  `ts`, and both open in the app you list `ts` under.
- **An app can define an extension's type**, so the type can change when you install another app. That shows as drift,
  and the next apply sets the new type.
- **An extension no app or macOS defines can't be set**, like `tsx`.
- **Folders can't be set**, because macOS only lets Finder handle them.
- **An app set for a single file in Finder's Get Info still wins** for that file.
