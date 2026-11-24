import process from "node:process"

import { host } from "tsinfra"

import { macosDefaults } from "#hosts/integrations/macos/defaults.ts"

// Read the domain from the environment because the host name needs it.
const domain = process.env["DEFAULTS_TEST_DOMAIN"]
if (domain === undefined) throw new Error("DEFAULTS_TEST_DOMAIN is not set")

// Put the domain in the host name, because tsinfra keeps saved state by host name and the tests run concurrently.
export default host({ name: `defaults-test-hotkeys-${domain}`, target: "@local" }, async (h) => {
  // Use a hotkey this Mac is assumed not to store (133) and an ID macOS doesn't have (99999), so the plan shows both whole.
  await macosDefaults(h, {
    hotkeys: { switchToSpace16: { enabled: true, shortcut: ["control", "option", "shift", "command", " "] } },
    "com.apple.symbolichotkeys": {
      AppleSymbolicHotKeys: {
        "133": { enabled: "raw", value: { type: "raw", parameters: [1, 2, 3, 4] } },
        "99999": { enabled: "raw" },
      },
    },
  })
})
