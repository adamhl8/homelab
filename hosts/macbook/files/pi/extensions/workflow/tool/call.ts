import { scope, type } from "arktype"

const { newItem: newItemSchema } = scope({
  newItem: { "+": "reject", title: "string.nonblank", "items?": "newItem[]" },
}).export()

// Describe every field in one flat object, because Anthropic's API refuses a union here.
export const parametersSchema = type({
  "+": "reject",
  action: "'name' | 'go' | 'add-items' | 'rename' | 'add-stage' | 'remove' | 'list' | 'finish'",
  "name?": "string",
  "stage?": "string",
  "skipped?": "boolean",
  "item?": "string",
  "title?": "string",
  "items?": newItemSchema.array(),
  "prompt?": "string",
  "in?": "string",
  "before?": "string",
  "after?": "string",
  "folder?": "'keep' | 'delete'",
})

const NEW_STAGE_FIELDS = {
  "+": "reject",
  action: "'add-stage'",
  stage: "string.nonblank",
  "prompt?": "string.nonblank",
} as const

export type WorkflowCall = typeof callSchema.infer

export const callSchema = type({ "+": "reject", action: "'name'", name: "string" })
  .or({ "+": "reject", action: "'go'", stage: "string", "skipped?": "boolean" })
  .or({
    "+": "reject",
    action: "'add-items'",
    items: newItemSchema.array().atLeastLength(1),
    "in?": "string",
    "before?": "string",
    "after?": "string",
  })
  .or({ "+": "reject", action: "'rename'", item: "string", title: "string.nonblank" })
  .or({ ...NEW_STAGE_FIELDS, before: "string" })
  .or({ ...NEW_STAGE_FIELDS, after: "string" })
  .or({ "+": "reject", action: "'remove'", stage: "string" })
  .or({ "+": "reject", action: "'remove'", item: "string" })
  .or({ "+": "reject", action: "'list'" })
  .or({ "+": "reject", action: "'finish'", folder: "'keep' | 'delete'", "skipped?": "boolean" })
  .narrow((call, ctx) => {
    if (call.action !== "add-items") return true
    const places = [call.in, call.before, call.after].filter((place) => place !== undefined)
    return places.length <= 1 || ctx.reject({ message: "only one of `in`, `before`, and `after` can be set" })
  })
