import bun from "bun"
import type { Host } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { fish } from "#hosts/integrations/fish.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"

const FISH = `${MACBOOK}/fish`

/** Links the configs of fish and its prompt, and sets fish up as the login shell. */
export const setupFish = async (h: Host) => {
  await linkFiles(h, {
    "~/.config/fish/config.fish": `${FISH}/config.fish`,
    "~/.config/fish/fish_plugins": `${FISH}/fish_plugins`,
    "~/.config/starship.toml": `${FISH}/starship.toml`,
  })

  const pluginsText = await bun.file(`${FISH}/fish_plugins`).text()
  await fish(h, pluginsText.split("\n").filter(Boolean))
}
