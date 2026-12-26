import type { Entry, Stage, WorkflowConfig } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { isLoop } from "#hosts/macbook/files/pi/extensions/workflow/config.ts"
import { isListedLoop } from "#hosts/macbook/files/pi/extensions/workflow/progress.ts"
import type { StagePlace } from "#hosts/macbook/files/pi/extensions/workflow/stage-list.ts"

/** Follows the config's loops down to the stages at a depth. That's one path, because a list has one loop at most. */
export const findConfigEntries = (config: WorkflowConfig, depth: number): Entry[] | undefined => {
  let entries: Entry[] | undefined = config.stages
  for (let level = 0; level < depth; level += 1) entries = entries?.find(isLoop)?.stages
  return entries
}

const listConfigStages = (config: WorkflowConfig, depth: number): Stage[] => {
  const entries = findConfigEntries(config, depth) ?? []
  return entries.flatMap((entry) => (isLoop(entry) ? [] : [entry]))
}

export const findConfigStage = (config: WorkflowConfig, place: StagePlace): Stage | undefined =>
  listConfigStages(config, place.depth).find(({ name }) => name === place.stage.name)

export const listAvailableNames = (config: WorkflowConfig, place: StagePlace): string[] => {
  const takenNames = new Set(place.siblings.flatMap((entry) => (isListedLoop(entry) ? [] : [entry.name])))
  return listConfigStages(config, place.depth).flatMap(({ name }) => (takenNames.has(name) ? [] : [name]))
}
