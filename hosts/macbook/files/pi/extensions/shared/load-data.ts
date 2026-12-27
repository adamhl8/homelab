import { readFile } from "node:fs/promises"

import type { ArkErrors } from "arktype"
import { type } from "arktype"
import type { Result } from "ts-explicit-errors"
import { attempt, err, isErr } from "ts-explicit-errors"
import { parse as parseYaml } from "yaml"

const createLoader =
  (parse: (text: string) => unknown) =>
  async <T>(filePath: string, schema: (input: unknown) => T | ArkErrors, label: string): Promise<Result<T>> => {
    // oxlint-disable-next-line bunisms/prefer-bun-file - Pi runs extensions under Node
    const text = await attempt(async () => readFile(filePath, "utf8"))
    if (isErr(text)) return err(`failed to read the ${label} at '${filePath}'`, text)

    const input = attempt(() => parse(text))
    if (isErr(input)) return err(`failed to parse the ${label} at '${filePath}'`, input)

    const data = schema(input)
    if (data instanceof type.errors) {
      const summary = err(data.summary, undefined)
      return err(`failed to validate the ${label} at '${filePath}'`, summary)
    }
    return data
  }

export const loadJson = createLoader(JSON.parse)

export const loadYaml = createLoader(parseYaml)

export const loadText = createLoader((text) => text)
