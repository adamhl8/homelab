import { glob } from "node:fs/promises"
import path from "node:path"

import { getAgentDir } from "@earendil-works/pi-coding-agent"
import type { Result } from "ts-explicit-errors"

import type { WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { loadWorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { isValidName } from "#hosts/macbook/files/pi/extensions/workflow/names.ts"

const FILE_NAME_ENDING = ".yaml"

export const getWorkflowsDir = (): string => path.join(getAgentDir(), "workflows")

export const listWorkflowNames = async (): Promise<string[]> => {
  const fileNames = await Array.fromAsync(glob(`*${FILE_NAME_ENDING}`, { cwd: getWorkflowsDir() }))
  const names = fileNames.map((fileName) => path.basename(fileName, FILE_NAME_ENDING))
  return names.filter((name) => isValidName(name)).toSorted()
}

export const loadWorkflow = async (name: string): Promise<Result<WorkflowConfig>> =>
  loadWorkflowConfig(path.join(getWorkflowsDir(), `${name}${FILE_NAME_ENDING}`))
