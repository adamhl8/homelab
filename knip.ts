import { knipConfig } from "@adamhl8/configs"

const config = knipConfig({
  // Ignore the system binaries the scripts shell out to because no package provides them.
  ignoreBinaries: ["adb", "diskutil", "openssl", "sdkmanager", "sgdisk", "sops", "tart"],
  // List every script as a runtime entry because there is no `src/` and each one runs on its own.
  entry: [
    "archive/incus-update/index.ts!",
    "hosts/*.ts!",
    "hosts/macbook/bin/*.ts!",
    "hosts/macbook/pi/extensions/*.ts!",
    "incus/homepage/env.ts!",
    "metal/serve.ts!",
    "tv/build.ts!",
    "vm/recovery-test.ts!",
  ],
})

export default config
