import { scope } from "arktype"

/** A workflow's own list of stages. The workflow is finished when none of them is the current one. */
export type Progress = typeof schemas.progress.infer

export type ListEntry = ListedStage | ListedLoop

/** A stage in the list. Its `prompt` replaces the config's instructions for it. */
export type ListedStage = typeof schemas.stage.infer

export type ListedLoop = typeof schemas.loop.infer

export type Item = typeof schemas.item.infer

const schemas = scope({
  progress: { "+": "reject", stages: "entry[]" },
  entry: "stage | loop",
  stage: {
    "+": "reject",
    name: "string.nonblank",
    done: "boolean",
    current: "boolean",
    "prompt?": "string.nonblank",
  },
  loop: { "+": "reject", forEach: "string.nonblank", items: "item[]" },
  item: { "+": "reject", title: "string.nonblank", stages: "entry[]" },
}).export()

export const progressSchema = schemas.progress

export const isListedLoop = (entry: ListEntry): entry is ListedLoop => "forEach" in entry
