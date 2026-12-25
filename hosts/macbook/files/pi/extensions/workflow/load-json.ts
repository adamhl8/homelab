import { readFile } from "node:fs/promises"

import type { ArkErrors } from "arktype"
import { type } from "arktype"
import type { Result } from "ts-explicit-errors"
import { attempt, err, isErr } from "ts-explicit-errors"

export const loadJson = async <T>(
  filePath: string,
  schema: (json: unknown) => T | ArkErrors,
  label: string,
): Promise<Result<T>> => {
  // oxlint-disable-next-line bunisms/prefer-bun-file - Pi runs extensions under Node
  const text = await attempt(async () => readFile(filePath, "utf8"))
  if (isErr(text)) return err(`failed to read the ${label} at '${filePath}'`, text)

  const json = attempt((): unknown => JSON.parse(text))
  if (isErr(json)) return err(`failed to parse the ${label} at '${filePath}'`, json)

  const data = schema(json)
  if (data instanceof type.errors) {
    const summary = err(data.summary, undefined)
    return err(`failed to validate the ${label} at '${filePath}'`, summary)
  }
  return data
}
