import { existsSync } from "node:fs"
import { glob, mkdir, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"

import { type } from "arktype"
import type { Result } from "ts-explicit-errors"
import { attempt, err, filterMap, isErr } from "ts-explicit-errors"

import { loadJson } from "#hosts/macbook/files/pi/extensions/shared/load-data.ts"
import { findName, isValidName } from "#hosts/macbook/files/pi/extensions/workflow/names.ts"
import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import { stagesSchema } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import type { StagePlace } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"
import { findCurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

export interface RunState {
  workflow: string
  progress: Progress
}

export interface NewRun extends RunState {
  name: string
}

interface Run extends RunState {
  name: string
  dir: string
  currentStage: StagePlace | undefined
}

export interface UnfinishedRun extends Run {
  currentStage: StagePlace
}

export const isUnfinished = (run: Run): run is UnfinishedRun => run.currentStage !== undefined

export const checkRunName = (name: string): Result => {
  if (isValidName(name)) return
  const rule = "one word, with only letters, numbers, dashes, and underscores, like 'csv-export'"
  return err(`a run's name has to be ${rule}`, undefined)
}

const PROGRESS_FILE_NAME = "progress.json"

const getRunsDir = (projectDir: string) => path.join(projectDir, ".workflow")

const getProgressPath = (runDir: string) => path.join(runDir, PROGRESS_FILE_NAME)

const runFileSchema = type({ "+": "reject", workflow: "string.nonblank", stages: stagesSchema })
type RunFile = typeof runFileSchema.infer

const formatRunFile = (runState: RunState): string => {
  const { workflow, progress } = runState
  const runFile: RunFile = { workflow, ...progress }
  return `${JSON.stringify(runFile, undefined, 2)}\n`
}

export const saveProgress = async (runDir: string, runState: RunState): Promise<Result> => {
  const progressPath = getProgressPath(runDir)
  const newProgressPath = `${progressPath}.new`

  const saveResult = await attempt(async () => {
    // Rename a finished file over the old one, because Pi can quit halfway through a write.
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(newProgressPath, formatRunFile(runState))
    await rename(newProgressPath, progressPath)
  })
  if (isErr(saveResult)) return err(`failed to save the progress at '${progressPath}'`, saveResult)
}

export const listRunNames = async (projectDir: string): Promise<string[]> => {
  const progressPaths = await Array.fromAsync(glob(`*/${PROGRESS_FILE_NAME}`, { cwd: getRunsDir(projectDir) }))
  const names = progressPaths.map((progressPath) => path.dirname(progressPath))
  return names.filter((name) => isValidName(name)).toSorted()
}

export const createRun = async (projectDir: string, newRun: NewRun): Promise<Result> => {
  const { name } = newRun
  const checkResult = checkRunName(name)
  if (isErr(checkResult)) return checkResult
  const runNames = await listRunNames(projectDir)
  const takenName = findName(runNames, name)
  if (takenName !== undefined) return err(`'${takenName}' already exists, use another name`, undefined)

  const runsDir = getRunsDir(projectDir)
  const runDir = path.join(runsDir, name)
  const ignorePath = path.join(runsDir, ".gitignore")
  const createResult = await attempt(async () => {
    await mkdir(runDir, { recursive: true })
    // Keep an ignore file that's already there, because the user may have changed it to commit their runs.
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    if (!existsSync(ignorePath)) await writeFile(ignorePath, "*\n")
    // The `wx` flag refuses to replace a run that another session created just now.
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(getProgressPath(runDir), formatRunFile(newRun), { flag: "wx" })
  })
  if (isErr(createResult)) return err(`failed to create the run at '${runDir}'`, createResult)
}

export const deleteRun = async (runDir: string): Promise<Result> => {
  const deleteResult = await attempt(async () => rm(runDir, { recursive: true }))
  if (isErr(deleteResult)) return err(`failed to delete '${runDir}'`, deleteResult)
}

export const loadRun = async (projectDir: string, name: string): Promise<Result<Run>> => {
  const dir = path.join(getRunsDir(projectDir), name)
  const runFile = await loadJson(getProgressPath(dir), runFileSchema, "progress")
  if (isErr(runFile)) return runFile
  const { workflow, stages } = runFile
  const progress = { stages }
  return { name, workflow, dir, progress, currentStage: findCurrentStage(progress) }
}

export const loadUnfinishedRuns = async (projectDir: string) => {
  const runNames = await listRunNames(projectDir)
  return filterMap(runNames, async (name) => {
    const run = await loadRun(projectDir, name)
    if (isErr(run)) return run
    return isUnfinished(run) ? run : undefined
  })
}
