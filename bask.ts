import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import { task } from "@adamhl8/bask"

export * from "@adamhl8/configs/bask"

export const vmTest = task(
  { desc: "Set up a throwaway macOS VM to run the layer -1 recovery path in" },
  async ({ sh }) => {
    await sh`bun ${path.join(import.meta.dir, "vm/recovery-test.ts")}`
  },
)

export const tvBuild = task(
  {
    desc: "Build Free My TV for the living room TV",
    args: { install: { short: "i", desc: "Install it on the TV after the build" } },
  },
  async ({ sh, args }) => {
    await sh`bun tv/build.ts ${args.install ? "--install" : []}`
  },
)

const HOTKEYS_DIR = "hosts/integrations/macos/defaults/hotkeys"

export const hotkeysGenerate = task({ desc: "Generate the hotkey IDs from this Mac's macOS" }, async ({ sh }) => {
  await sh`bun ${HOTKEYS_DIR}/generate.ts`
  await sh`oxfmt ${HOTKEYS_DIR}/ids.json`
})

// Read the global and the `-currentHost` defaults, because a toggle can write to either.
const DEFAULTS_READS = {
  defaults: ["defaults", "read"],
  "defaults-current-host": ["defaults", "-currentHost", "read"],
}

export const defaultsDiff = task(
  { desc: "Find which defaults key a macOS settings toggle maps to" },
  async ({ sh }) => {
    const dir = await mkdtemp(path.join(tmpdir(), "defaults-diff-"))
    const snapshot = async (folder: string) =>
      Promise.all(
        Object.entries(DEFAULTS_READS).map(async ([name, command]) =>
          Bun.write(path.join(dir, folder, name), await sh`${command}`.echo(false).text()),
        ),
      )

    try {
      await snapshot("before")
      // oxlint-disable-next-line no-alert -- Bun's `prompt` reads a line from the terminal
      prompt("Change a setting now, then press Enter.")
      await snapshot("after")
      // Use `nothrow` because `git diff --no-index` exits 1 when the files differ.
      await sh`git --no-pager diff --no-index before after`.cwd(dir).echo(false).nothrow()
    } finally {
      await rm(dir, { recursive: true })
    }
  },
)
