import { glob, mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import type { Result } from "ts-explicit-errors"
import { attempt, err, isErr } from "ts-explicit-errors"

import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import type { CurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/current-stage.ts"
import { findCurrentStage } from "#hosts/macbook/files/pi/extensions/workflow/current-stage.ts"
import {
  createProgress,
  loadProgress,
  PROGRESS_FILE_NAME,
} from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"

export interface Workflow {
  name: string
  currentStage: CurrentStage | undefined
}

export interface UnfinishedWorkflow extends Workflow {
  currentStage: CurrentStage
}

export const isUnfinished = (workflow: Workflow): workflow is UnfinishedWorkflow => workflow.currentStage !== undefined

const WORKFLOW_NAME = /^[0-9a-z]+(?:-[0-9a-z]+)*$/v
const WHITESPACE = /\s+/v

/** Turns what was typed into a name that's safe to use as a folder. */
export const toWorkflowName = (input: string): Result<string> => {
  const name = input.trim().toLowerCase().split(WHITESPACE).join("-")
  if (WORKFLOW_NAME.test(name)) return name
  return err("a workflow's name can only have letters, numbers, and single dashes between them", undefined)
}

const getWorkflowsDir = (projectDir: string) => path.join(projectDir, ".workflow")

const getWorkflowDir = (projectDir: string, name: string) => path.join(getWorkflowsDir(projectDir), name)

export const createWorkflow = async (projectDir: string, name: string): Promise<Result> => {
  const workflowsDir = getWorkflowsDir(projectDir)
  const ignoreResult = await attempt(async () => {
    await mkdir(workflowsDir, { recursive: true })
    // oxlint-disable-next-line bunisms/prefer-bun-write - Pi runs extensions under Node
    await writeFile(path.join(workflowsDir, ".gitignore"), "*\n")
  })
  if (isErr(ignoreResult)) return err(`failed to create the folder for workflows at '${workflowsDir}'`, ignoreResult)

  return createProgress(getWorkflowDir(projectDir, name))
}

export const listWorkflowNames = async (projectDir: string): Promise<string[]> => {
  const progressPaths = await Array.fromAsync(glob(`*/${PROGRESS_FILE_NAME}`, { cwd: getWorkflowsDir(projectDir) }))
  return progressPaths.map((progressPath) => path.dirname(progressPath)).toSorted()
}

export const loadWorkflow = async (
  projectDir: string,
  name: string,
  config: WorkflowConfig,
): Promise<Result<Workflow>> => {
  const progress = await loadProgress(getWorkflowDir(projectDir, name), config)
  if (isErr(progress)) return progress
  return { name, currentStage: findCurrentStage(config, progress) }
}
