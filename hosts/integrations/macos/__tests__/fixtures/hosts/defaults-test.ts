import process from "node:process"

import { host } from "tsinfra"

import { macosDefaults } from "#hosts/integrations/macos/defaults.ts"
import { data } from "#hosts/integrations/macos/defaults/value.ts"

// Read the domain from the environment because each test writes its own throwaway domain.
const domain = process.env["DEFAULTS_TEST_DOMAIN"]
if (domain === undefined) throw new Error("DEFAULTS_TEST_DOMAIN is not set")

// Put the domain in the host name, because tsinfra keeps saved state by host name and the tests run concurrently.
export default host({ name: `defaults-test-${domain}`, target: "@local" }, async (h) => {
  await macosDefaults(h, {
    [domain]: {
      flag: true,
      count: 2,
      ratio: 0.5,
      delay: 0.2,
      "Key With Space": "x",
      text: 'q"$\\\n⌘',
      list: ["b", "a"],
      blob: data("AAEC"),
      // oxlint-disable-next-line unicorn/no-null - `null` is how a setting removes a key
      gone: null,
      dict: {
        keep: { nested: 1 },
        shortcut: { secureData: data("AAEC"), string: "⌘" },
        // oxlint-disable-next-line unicorn/no-null - `null` is how a setting removes a key
        cleanup: { stale: null },
      },
    },
  })
})
