import process from "node:process"

import { type } from "arktype"
import { host } from "tsinfra"

import { fileHandlers } from "#hosts/integrations/macos/file-handlers.ts"

const handlersSchema = type("string.json.parse").to({ "[string]": "string[]" })

// Read the handlers and the name's suffix from the environment, because each test plans its own.
// tsinfra keeps saved state by host name, and the tests run concurrently.
const handlers = handlersSchema.assert(process.env["FILE_HANDLERS_TEST"])
const suffix = process.env["FILE_HANDLERS_TEST_ID"] ?? ""

export default host({ name: `file-handlers-test-${suffix}`, target: "@local" }, async (h) => {
  await fileHandlers(h, handlers)
})
