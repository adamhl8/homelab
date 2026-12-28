import type { Host } from "tsinfra"

import { nodeVersions } from "#hosts/integrations/node.ts"
import type { SetupOptions } from "#hosts/lib/setup-options.ts"

/** Installs Node. `needs` is the steps that install `fnm`. */
export const setupNode = async (h: Host, options: SetupOptions) => {
  const { needs } = options
  await nodeVersions(h, ["latest", "22"], { default: "latest", needs })
}
