import process from "node:process"

import { host } from "tsinfra"

import { macosDefaults } from "#hosts/integrations/macos/defaults.ts"
import { data } from "#hosts/integrations/macos/defaults/value.ts"

// Read the domain from the environment because each test writes its own throwaway domain.
const domain = process.env["DEFAULTS_TEST_DOMAIN"]
if (domain === undefined) throw new Error("DEFAULTS_TEST_DOMAIN is not set")

export default host({ name: "defaults-test", target: "@local" }, async (h) => {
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
      dict: { keep: { nested: 1 }, shortcut: { secureData: data("AAEC"), string: "⌘" } },
    },
  })
})
