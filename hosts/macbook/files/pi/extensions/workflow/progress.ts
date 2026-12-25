import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import { scope } from "arktype"
import type { Result } from "ts-explicit-errors"
import { attempt, err, isErr } from "ts-explicit-errors"

import type { Entry, WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { isLoop } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { loadJson } from "#hosts/macbook/files/pi/extensions/workflow/load-json.ts"

/** What has happened in a workflow. A stage it doesn't list isn't done. */
export type Progress = typeof schemas.progress.infer

const PROGRESS_FIELDS = {
  "+": "reject",
  done: "boolean",
  stages: "Record<string, status>",
  items: "Record<string, item[]>",
} as const

const schemas = scope({
  status: "'requested' | 'done' | 'skipped'",
  progress: PROGRESS_FIELDS,
  item: { title: "string.nonblank", ...PROGRESS_FIELDS },
}).export()

export const PROGRESS_FILE_NAME = "progress.json"

const getProgressPath = (workflowDir: string) => path.join(workflowDir, PROGRESS_FILE_NAME)

export const createProgress = async (workflowDir: string): Promise<Result> => {
  const progressPath = getProgressPath(workflowDir)
  const progress: Progress = { done: false, stages: {}, items: {} }

  const createResult = await attempt(async () => {
    await mkdir(workflowDir, { recursive: true })
    // The `wx` flag refuses to replace a workflow that already exists.
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(progressPath, `${JSON.stringify(progress, undefined, 2)}\n`, { flag: "wx" })
  })
  if (isErr(createResult)) return err(`failed to create the progress at '${progressPath}'`, createResult)
}

/** Finds the path to unfinished items that the workflow would never reach, because the config doesn't have their loop. */
const findUnreachableItemsPath = (progress: Progress, entries: Entry[]): PropertyKey[] | undefined => {
  if (progress.done) return

  const loops = entries.filter(isLoop)
  for (const [forEach, items] of Object.entries(progress.items)) {
    const loop = loops.find((entry) => entry.forEach === forEach)
    if (!loop) {
      if (items.every(({ done }) => done)) continue
      return ["items", forEach]
    }

    for (const [index, item] of items.entries()) {
      const nestedPath = findUnreachableItemsPath(item, loop.stages)
      if (nestedPath) return ["items", forEach, index, ...nestedPath]
    }
  }
  return undefined
}

export const loadProgress = async (workflowDir: string, config: WorkflowConfig): Promise<Result<Progress>> => {
  const progressSchema = schemas.progress.narrow((progress, ctx) => {
    const relativePath = findUnreachableItemsPath(progress, config.stages)
    if (!relativePath) return true
    return ctx.reject({ expected: "a loop in the workflow config, because it has unfinished items", relativePath })
  })
  return loadJson(getProgressPath(workflowDir), progressSchema, "progress")
}
