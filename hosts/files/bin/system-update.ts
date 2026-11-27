#!/usr/bin/env bun

import os from "node:os"
import path from "node:path"

import { $ } from "bun"

const BUN_GLOBAL_DIR = path.join(os.homedir(), ".bun/install/global")

await $`brew update --force`
await $`brew upgrade --greedy`
await $`brew autoremove`
await $`brew cleanup --prune=all --scrub`

await $`bunx taze latest --force --write && rm -rf node_modules/ bun.lock && bun install --force`.cwd(BUN_GLOBAL_DIR)

await $`fish --login --interactive --command 'fisher update'`
