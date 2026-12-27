import { glob, mkdir, rename, writeFile } from "node:fs/promises"
import path from "node:path"

import { type } from "arktype"
import type { Result } from "ts-explicit-errors"
import { attempt, err, filterMap, isErr } from "ts-explicit-errors"

import { loadJson } from "#hosts/macbook/files/pi/extensions/shared/load-data.ts"
import { isValidName } from "#hosts/macbook/files/pi/extensions/workflow/names.ts"
import type { Progress } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import { stagesSchema } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import type { StagePlace } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"
import { findCurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

interface Run {
  name: string
  workflow: string
  dir: string
  progress: Progress
  currentStage: StagePlace | undefined
}

export interface UnfinishedRun extends Run {
  currentStage: StagePlace
}

export const isUnfinished = (run: Run): run is UnfinishedRun => run.currentStage !== undefined

export const checkRunName = (name: string): Result => {
  if (isValidName(name)) return
  return err("a run's name has to be one word, with only letters, numbers, dashes, and underscores", undefined)
}

const PROGRESS_FILE_NAME = "progress.json"

const getRunsDir = (projectDir: string) => path.join(projectDir, ".workflow")

const getProgressPath = (runDir: string) => path.join(runDir, PROGRESS_FILE_NAME)

type SavedProgress = Pick<Run, "workflow" | "progress">

const runFileSchema = type({ "+": "reject", workflow: "string.nonblank", stages: stagesSchema })
type RunFile = typeof runFileSchema.infer

const formatRunFile = (savedProgress: SavedProgress): string => {
  const { workflow, progress } = savedProgress
  const runFile: RunFile = { workflow, ...progress }
  return `${JSON.stringify(runFile, undefined, 2)}\n`
}

export const saveProgress = async (runDir: string, savedProgress: SavedProgress): Promise<Result> => {
  const progressPath = getProgressPath(runDir)
  const newProgressPath = `${progressPath}.new`

  const saveResult = await attempt(async () => {
    // Rename a finished file over the old one, because Pi can quit halfway through a write.
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(newProgressPath, formatRunFile(savedProgress))
    await rename(newProgressPath, progressPath)
  })
  if (isErr(saveResult)) return err(`failed to save the progress at '${progressPath}'`, saveResult)
}

type NewRun = Pick<Run, "name" | "workflow" | "progress">

export const createRun = async (projectDir: string, newRun: NewRun): Promise<Result> => {
  const runsDir = getRunsDir(projectDir)
  const runDir = path.join(runsDir, newRun.name)
  const createResult = await attempt(async () => {
    await mkdir(runDir, { recursive: true })
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(path.join(runsDir, ".gitignore"), "*\n")
    // The `wx` flag refuses to replace a run that already exists.
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(getProgressPath(runDir), formatRunFile(newRun), { flag: "wx" })
  })
  if (isErr(createResult)) return err(`failed to create the run at '${runDir}'`, createResult)
}

export const listRunNames = async (projectDir: string): Promise<string[]> => {
  const progressPaths = await Array.fromAsync(glob(`*/${PROGRESS_FILE_NAME}`, { cwd: getRunsDir(projectDir) }))
  return progressPaths.map((progressPath) => path.dirname(progressPath)).toSorted()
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
