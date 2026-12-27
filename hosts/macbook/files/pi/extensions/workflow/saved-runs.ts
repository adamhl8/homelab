import { glob, mkdir, rename, writeFile } from "node:fs/promises"
import path from "node:path"

import type { Result } from "ts-explicit-errors"
import { attempt, err, isErr } from "ts-explicit-errors"

import { loadJson } from "#hosts/macbook/files/pi/extensions/shared/load-data.ts"
import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import { progressSchema } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import type { StagePlace } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"
import { findCurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

interface Run {
  name: string
  dir: string
  progress: Progress
  currentStage: StagePlace | undefined
}

export interface UnfinishedRun extends Run {
  currentStage: StagePlace
}

export const isUnfinished = (run: Run): run is UnfinishedRun => run.currentStage !== undefined

const RUN_NAME = /^[0-9a-z]+(?:-[0-9a-z]+)*$/v
const WHITESPACE = /\s+/v

/** Turns what was typed into a name that's safe to use as a folder. */
export const toRunName = (input: string): Result<string> => {
  const name = input.trim().toLowerCase().split(WHITESPACE).join("-")
  if (RUN_NAME.test(name)) return name
  return err("a run's name can only have letters, numbers, and single dashes between them", undefined)
}

const PROGRESS_FILE_NAME = "progress.json"

const getRunsDir = (projectDir: string) => path.join(projectDir, ".workflow")

const getProgressPath = (runDir: string) => path.join(runDir, PROGRESS_FILE_NAME)

const formatProgress = (progress: Progress) => `${JSON.stringify(progress, undefined, 2)}\n`

export const saveProgress = async (runDir: string, progress: Progress): Promise<Result> => {
  const progressPath = getProgressPath(runDir)
  const newProgressPath = `${progressPath}.new`

  const saveResult = await attempt(async () => {
    // Rename a finished file over the old one, because Pi can quit halfway through a write.
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(newProgressPath, formatProgress(progress))
    await rename(newProgressPath, progressPath)
  })
  if (isErr(saveResult)) return err(`failed to save the progress at '${progressPath}'`, saveResult)
}

export const createRun = async (projectDir: string, name: string, progress: Progress): Promise<Result> => {
  const runsDir = getRunsDir(projectDir)
  const runDir = path.join(runsDir, name)
  const createResult = await attempt(async () => {
    await mkdir(runDir, { recursive: true })
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(path.join(runsDir, ".gitignore"), "*\n")
    // The `wx` flag refuses to replace a run that already exists.
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(getProgressPath(runDir), formatProgress(progress), { flag: "wx" })
  })
  if (isErr(createResult)) return err(`failed to create the run at '${runDir}'`, createResult)
}

export const listRunNames = async (projectDir: string): Promise<string[]> => {
  const progressPaths = await Array.fromAsync(glob(`*/${PROGRESS_FILE_NAME}`, { cwd: getRunsDir(projectDir) }))
  return progressPaths.map((progressPath) => path.dirname(progressPath)).toSorted()
}

export const loadRun = async (projectDir: string, name: string): Promise<Result<Run>> => {
  const dir = path.join(getRunsDir(projectDir), name)
  const progress = await loadJson(getProgressPath(dir), progressSchema, "progress")
  if (isErr(progress)) return progress
  return { name, dir, progress, currentStage: findCurrentStage(progress) }
}
