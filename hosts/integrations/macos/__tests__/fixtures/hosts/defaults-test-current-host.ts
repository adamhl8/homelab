import process from "node:process"

import { host } from "tsinfra"

import { macosDefaults } from "#hosts/integrations/macos/defaults.ts"

// Read the domain from the environment because each test writes its own throwaway domain.
const domain = process.env["DEFAULTS_TEST_DOMAIN"]
if (domain === undefined) throw new Error("DEFAULTS_TEST_DOMAIN is not set")

// Put the domain in the host name, because tsinfra keeps saved state by host name and the tests run concurrently.
export default host({ name: `defaults-test-current-host-${domain}`, target: "@local" }, async (h) => {
  await macosDefaults(h, {
    [domain]: { anyHost: 1 },
    currentHost: { [domain]: { "dotted.key.name": [{ src: 1, dst: 2 }] } },
  })
})
