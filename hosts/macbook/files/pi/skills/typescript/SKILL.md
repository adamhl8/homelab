---
name: typescript
description: My TypeScript conventions (runtime APIs, error handling, naming, imports, module layout, types, data-driven code, stages, functions, classes, lint suppressions, tests, project tasks, entrypoints). Use when writing, reviewing, or refactoring TypeScript.
---

# Writing TypeScript

The following are guidelines you must follow when writing any TypeScript code.

## Runtime

Use a runtime's APIs only in code that runtime runs. Ask what runs each file:

- Code the project ships or deploys follows the `engines` field in `package.json`. Under `engines.bun` it uses Bun APIs. Otherwise (`engines.node`, or no `engines`) it uses `node:` modules only, and that includes a shipped CLI (`node:child_process` or `execa`, not `$` from `"bun"`).
- A plugin loaded by a browser-like host (Obsidian, IINA) runs on neither runtime, so it uses neither runtime's APIs.
- Code that only Bun runs uses Bun APIs, even under `engines.node`: tests under `bun test`, a `bask.ts`, scripts run with `bun`. When a tool runs it under Node instead (vitest, a tool that breaks under Bun), it uses Node APIs.

Wherever Bun APIs apply, prefer them over the Node ones: `bun.file`/`bun.write` instead of `node:fs` reads and writes, `$` or `spawn` instead of `node:child_process`, and in general Bun's native API when it has one for what the code does by hand (`Glob`, `bun:sqlite`, `bun.serve`, `sleep`, `bun.password`). The Node API stays where Bun has no equivalent: directory operations (`rm` with `recursive`, `cp`, `mkdtemp`), `node:path`, and `node:os`. `bun.write` creates missing parent directories, so it needs no `mkdir` first.

## Error Handling

A `Result` error means the program couldn't do its job. An expected outcome that the program reports, like a remote host that couldn't be reached, is data in the return value, not an error.

Applications and libraries handle errors differently:

- **Applications** treat errors as values with the `ts-explicit-errors` package.
- **Libraries** throw. Consumers shouldn't need to know what a `Result` is or install `ts-explicit-errors`. A library may still use `Result` internally, but its public API throws.

### ts-explicit-errors

You must fetch and read the README at: https://raw.githubusercontent.com/adamhl8/ts-explicit-errors/refs/heads/main/README.md

- The default type of `Result` is `Result<void>`, so don't specify `void`.
- Always annotate the return type of a function that returns a `Result`: `Promise<Result<User>>`.
- `err` always takes a cause. Pass `undefined` when there isn't one: `err("channel not found", undefined)`.
- Read an error with `messageChain(error)`.
- Don't use the `context` argument unless requested. One exception is carrying a value, such as an exit code, up to the top level.
- Use `filterMap` to run a fallible function over many items and collect the errors.
- Wrap an async call in an async arrow function: `await attempt(async () => client.fetch())`.
- Branch on the error, not on its absence: `if (isErr(user)) return user`, then carry on with the value. Don't write `if (!isErr(user)) return user`, because the code below it reads as the normal path when it only runs after the failure.

Name a variable or a field after the success value, not the result, like `stdout` or `output: Result<CommandOutput>`. Use a `...Result` name only for a `Result<void>`:

```ts
const guild = await attempt(async () => client.guilds.fetch(guildId))
if (isErr(guild)) return err(`failed to fetch guild '${guildId}'`, guild)

const saveResult = await saveApplicant(applicant)
if (isErr(saveResult)) return err("failed to save applicant", saveResult)
```

When there's no context to add, return the error as is:

```ts
const settings = await getSettings(guild)
if (isErr(settings)) return settings
```

### Error messages

- When wrapping an error, start the message with "failed" and include any relevant context: ``err(`failed to read the file at '${path}'`, readResult)``
- When there is no cause, describe what's wrong: `"channel not found"`, `` `series id is missing for series '${title}'` ``
- Wrap a variable in single quotes. Don't quote numbers like positions or counts.
- Wrapped and leaf messages are lowercase. Messages shown to a user, and errors thrown by a library, are capitalized sentences: `` `Unknown field '${field}'` ``

### Boundaries

When a framework callback expects a thrown error (a command handler, an event listener, a CLI option default), convert the `Result` at the boundary:

```ts
if (isErr(result)) throw new Error(messageChain(err("failed to close application", result)))
```

### Library errors

A library throws an `Error` subclass that sets `name`:

```ts
export class FilterQLError extends Error {
  public constructor(message: string) {
    super(message)
    this.name = "FilterQLError"
  }
}
```

### try/catch

Do not use try/catch unless you have to. This is what `attempt()` is for. The exceptions are:

- `try`/`finally` to clean up a resource, such as a temp directory.
- A bare `catch` that returns a default when failure is expected, such as building a regex from user input.

## Code Style

- When the body of an `if` statement is a single statement, don't use braces. Keep it on the same line as the `if` when it fits. When the formatter wraps it onto the next line, it still gets no braces. Use braces only when the statement itself spans multiple lines.
- More generally, any statement that can be cleanly written on a single line should be written on a single line (arrow functions, `else`, etc).
- Give a value that carries meaning a named constant in `SCREAMING_SNAKE_CASE` at the module level: `MESSAGE_TEXT_LIMIT`, `TEMPLATES_DIR`. Obvious literals can stay inline, such as `retry: 2` or `slice(0, -1)`.
- Name a constant for the program's own wording, like an error message or a prompt. Text matched in another tool's output, like sudo's `incorrect password attempt`, goes inline where it's matched, with a comment that says what it matches and any locale or wording caveat. Give matched text a constant only when it's used in more than one place, or when it's unreadable without a name, like an escape code.
- Define regexes as module-level constants and use the `v` flag: `const WHITESPACE = /\s/v`
- Use kebab-case file names.
- Name a boolean so it reads as the answer to a yes-or-no question. Usually that's an `is` or `has` prefix (`isProd`, `hasRequiredRole`), but naming what the answer is about can be clearer: `checkPassed`.
- Give an intermediate value a named `const` when its name says what the value is, rather than building it inside another expression. This matters most for a conditional or a call inside an object literal, a call's arguments, or a template string. A non-trivial condition becomes a named boolean. Leave an expression inline when its name would only repeat it, like `Object.keys(record)`.

  ```ts
  // Before
  await sendEmail({ to: user.email, subject: isOverdue(invoice) ? "Payment overdue" : "Invoice ready" })

  // After
  const subject = isOverdue(invoice) ? "Payment overdue" : "Invoice ready"
  await sendEmail({ to: user.email, subject })
  ```

- Start function names with a verb: `getSettings`, `buildEpisodeEntry`, `toMarkdown`.
- Name a value for what it really holds. If the name and the contents drift apart, rename it.
- Prefer a slightly longer name that describes the thing over a short one that needs explaining.
- Name a public type for what it means to a reader of the API, not for how it's implemented.
- Name something for what it can do, not for who currently uses it.
- Name the parts of a type so they read as parts of it, not as siblings.
- Once a word has a specific meaning in a codebase, don't reuse it for something else. Settle the domain's vocabulary and use it consistently in code and docs.
- Name a variable after the function that produced it: `const report = buildReport(...)`.
- When a value exists both as data and in a rendered form, name them as a pair, with a suffix marking the rendered one.
- Give each thing in a scope its own name. When two values would share a name, rename one, even when destructuring.
- Order properties by their role, and keep the same order everywhere the properties appear: the type, object literals, destructuring, and parameter lists.
  1. **Identity:** what the value is. A name, then what kind of thing it is (its discriminant or status), then anything that only qualifies those, like a status's reason.
  2. **Content:** what the value exists to hold, often a list or the values it compares.
  3. **Attachments:** what comes with the content but can be absent, like an error, its hints, a label, or a command's output. These are usually optional or `| undefined`.
  4. **Bookkeeping:** what only the code that handles the value reads, like the levels it shows at or where it's placed, never what it means.

  The role decides the order, not where a property is declared. A base interface's or an intersection's properties take their place by role among the type's own, so a base that's bookkeeping goes last, even when it's extended first. Variants of one union keep the properties they share in the same place.

  When the roles don't decide, take the order from the source a reader would open:
  - The hand-written type, not the type the compiler infers. A schema declared against it with `type.declare`, or reshaped with `.merge` or `.pipe`, doesn't change the order. A type derived from a schema takes the schema's order.
  - An interface's bases first, in the order its `extends` lists them and each in its own order, then its own properties.
  - An intersection left to right. `Pick`, `Omit`, `Partial`, and the like keep the order of the type they wrap.
  - A destructuring of some of the properties keeps their relative order.

  ```ts
  interface Entry extends ShownLevels {
    name: string
    kind: EntryKind
    items: Item[]
    error: Error | undefined
  }

  const entry = { name, kind, items, error, from }

  interface FileOptions extends FileAttributeOptions, NeedsOptions {
    secret?: boolean
    validate?: ValidateFunction
  }

  const { mode, needs, secret, validate } = options
  ```

- Prefer modern, non-mutating built-ins: `toSorted`, `toReversed`, `.at()`, `Object.hasOwn`, `replaceAll`, `Array.fromAsync`.
- Look up a key that comes from outside the program with an own-property check (`Object.hasOwn`), not plain indexing, because an object literal also "has" inherited names like `constructor` and `toString`.
- Before hand-rolling a utility, check `remeda` (`omit`, `unique`, `capitalize`), `ts-extras` (typed `objectKeys`, `objectEntries`), and `type-fest` (utility types). A library's utility type can differ from a hand-written one in edge cases. Swap one in only when the type tests pass, and where you keep your own, say why in one line.
- For logic with real rules, like formatting units, prefer a small, focused library over hand-rolled code. Hand-roll it when the library's assumptions don't fit the case.
- Use `_` for an unused parameter.

### Strict compiler options

Assume `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`, and `exactOptionalPropertyTypes` are on:

```ts
const first = query[0] ?? ""
const last = tokens.at(-1)
const [field = "", direction = "asc"] = args
const ciToken = process.env["CI_TOKEN"]
```

## Early returns

Prefer early returns over nested conditionals. Some examples:

```ts
if (isErr(result)) return err("context", result)
if (!hasFile) continue
if (value === undefined) return
```

## Imports and Exports

- When using a built-in Node module such as `path`, always use the node specifier in the import statement: `"node:path"`
- Always prefer the async/promise version of a module if it exists: `"node:fs/promises"`
- When using a built-in Node module, use the default export. For example, use `import path from "node:path"` instead of `import { basename } from "node:path"`, because `path.basename()` is more readable than `basename()`.
- Import a runtime global instead of using it: `import process from "node:process"`, `import { Buffer } from "node:buffer"`, `import bun from "bun"`. Never use the global `Bun`.
- Use a named import when the bare name reads clearly on its own: `import { $, CryptoHasher, Glob, sleep, spawn, which } from "bun"`. Use the namespace when the name is generic enough to collide with a local or another library (`file`, `write`, `serve`, `env`, `password`): `bun.file(...)`, `bun.write(...)`, `bun.password.hash(...)`. Module imports like `bun:test` and `bun:sqlite` are already explicit and stay as they are.
- Use `import type` for type-only imports, in its own statement:

  ```ts
  import type { Result } from "ts-explicit-errors"
  import { attempt, err, isErr } from "ts-explicit-errors"
  ```

### Local imports

Import local files through the package's subpath imports (the `imports` field in `package.json`), never with relative paths:

```jsonc
// package.json
{ "imports": { "#*": "./src/*" } }
```

```ts
import { RadarrClient } from "#arr-client/radarr-client.ts"
import packageJson from "#package.json" with { type: "json" }
import { formatSize } from "#utils.ts"
```

- Local imports always end with the actual file extension (`.ts`, `.tsx`, etc).
- No relative import survives anywhere, sibling and child imports included, in source and test files.
- ESM has no directory resolution, so an import names the file itself: `#arr-client/radarr-client.ts`, not `#arr-client`.
- If the project doesn't have an `imports` field yet, add `"#*": "./src/*"`. It's the only internal-import alias: rewrite any other (a tsconfig `paths` block, a differently named `imports` key) to it. A build tool like tsdown rewrites these back to relative paths in its output, so this is safe for published libraries.

### Module layout

- A package is a folder of related modules. It takes one of two shapes:
  - **A module's parts.** The module sits beside the folder, under the same name, and the code split out of it goes inside: `file.ts` and `file/write.ts`. When a module grows too large, this is how it splits. Rust, Elixir, Ruby, Nim, and Zig lay modules out the same way.
  - **Peer modules.** Modules that belong together with no central one, like `diff/file.ts`, `diff/list.ts`, and `diff/limits.ts`.
- Give a module a folder for its parts when part of it is a job of its own that a reader would want to read separately, like the parsing in a module that also acts on what it parsed. Length prompts the question but doesn't decide it: past about 150 lines, look for such a part. Move a part out when it stands on its own, with one or two exports and no need for a value from the main module. The main module keeps what it's about, like its main types and functions. Keep a type next to its schema. Don't move a few lines just to move them.
- Never name a module after its own folder, like `file/file.ts`. The module a folder belongs to sits beside it.
- A folder can drop a suffix from its module's name, like `.base` or `.config`: `bask.base.ts` can sit beside `bask/`.
- Name each module for what it holds. A file name inside a folder drops the folder's name when what's left still says what the module is: `file/write.ts`, not `file/file-write.ts`. Keep the name when dropping it would leave a word that names something else: `recorder/session-recorder.ts` is the session's recorder, and `recorder/session.ts` would read as the session itself.
- When a peer module wants its folder's name, the folder's name is too narrow. Rename the folder: `step-options/step-options.ts` beside `handler-options.ts` became `options/shell.ts` and `options/handler.ts`.
- `utils.ts` is the exception. It holds general-purpose helpers and can grow as more arrive. Code tied to one feature gets a module named for it, even when it's a single function: `env/require-when.ts`, not `env/utils.ts`.
- Nest a package inside another when only that package's modules use it.
- Import a name from the module that declares it, at any depth. No module stands in front of a folder.
- A module never imports, at runtime, code that uses its own package. So `file/write.ts` can't import a value from `file.ts`, because `file.ts` uses `file/`. Move what the parts share into the folder, like `file/shared.ts`. A type-only import is fine, because TypeScript removes it.
- Sibling packages don't import each other at runtime in both directions. When they do, pass the value in instead of importing it, move the module to the side it belongs to, or move what both need into a package beside them. Type-only imports don't count.
- A lower-level module declares the shape of what it takes, instead of importing a type from a module that calls it. The caller passes a value that fits, like `createStepTransport` taking `{ sudo, variables }`, with the session merging its options into that.
- Keep a general mechanism apart from the data about particular cases. The mechanism takes its table as an argument and names no case, and the module about the cases holds the table.
- Code that several packages use but none owns is shared code, like a `utils.ts` or a `shared/` package. It goes in the nearest package that holds every module that uses it, and any module inside that package may import it, as long as the shared code doesn't use the importer's own package.
- A folder can be a set of one kind of thing, like `configs/` holding the base configs. It holds only modules of that kind, plus the folders of their parts. Code those modules share that isn't one of them goes beside the folder, in the package that holds it: `merge-config.ts` beside `configs/`, not inside it. This overrides the nesting and nearest-package rules above.
- Tests may import any module.

### Exports

- Don't use default exports. The exception is a file a tool requires to have one, such as a config file.
- Export a declaration directly (`export const foo = ...`), not with a separate `export { foo }`.
- Re-exports (`export { foo } from "..."`) belong only in an entry point's `index.ts`, like `src/index.ts`. Write them as `export ... from`, not as an import followed by `export { ... }`.

## Types

- Use `interface` for object shapes. Use `type` for unions, mapped types, and function types.
- Order types outside-in, with the main type first and its parts below. Values go inside-out, because a `const` must be defined before it's used. Keep a type next to its schema even when that breaks the order.
- In a module that derives types from values, group by topic: each section's values, then the types and functions built from them. "Values inside-out" applies within a section, not across the file.
- Don't store a field that another field determines. Derive it where it's needed. The exception is a discriminant that groups another discriminant's values, like an `isVehicle: true` beside a `kind` of `"car"` or `"bike"`, with `isVehicle: false` beside `"walk"`. TypeScript narrows a union on one value at a time, so code that narrows to the group would otherwise need a guard that re-checks the values. Type each variant's field as a literal, so the two can't disagree.
- Shape a type around what the value means, not around how the code gets it. A type that exists because one call happens to fetch part of the data, like an `Omit<T, "x">` for "everything but the part read separately", ties the types to an implementation detail.
- When code takes part of a larger interface, and that part is a concept of its own, declare the part as a named interface, and have the larger one extend it. A `Pick<T, ...>` at the use site hides the concept, and ties the code to all of `T`. Keep `Pick` and `Omit` for a type that means "these fields of `T`", like the options a record shows, where `T` stays the source of truth.
- Don't carry a value's parts separately only to put them together later. Build the value its users want where its parts come together, and pass that.
- Use `as const satisfies T` when something derives from a table's literal types. This checks the shape and keeps the literal types:

  ```ts
  const hiddenFields = {
    qualityProfile: { type: "string", alias: "qp" },
    audioLanguage: { type: "string", alias: "al" },
  } as const satisfies Schema
  ```

  Give the type a table satisfies a name, and name its axes as unions of their own, so the table's shape reads before its contents.

- Model variants as discriminated unions. Pick the discriminant's name for what it means, and use the same name for the same idea across a codebase.
- When which values a field can hold depends on the variant, give each variant the field with its own type, rather than the full union on a shared base. A generic over the kind can then look up its own values, so a function can't be given a value its kind never gets.
- Make a property optional when whoever writes the object may leave it out, like an option, or when which keys are present is the data. When code builds the object and always knows the answer, make it required and `T | undefined`, so a builder can't forget it. When only some kinds have it, put it on those variants of a discriminated union. Avoid `x?: T | undefined`, except to pass along a value that may already be undefined. A conditional spread, or an `if` that sets a property afterward, usually means the property should be required and `T | undefined`.
- Write type guards (`value is T`) instead of casting.
- Type a named constant with `satisfies T` when something relies on its literal types. A rules table can use `: Record<...>`.
- Avoid `as`. When a cast is unavoidable, suppress the lint rule inline with a reason.
- TypeScript can't keep each key's own type when code maps over an object generically, with `mapValues`, `Object.entries`, or a loop over keys. Typed entries don't help, because the callback sees every key and value as unions. Either accept one cast with the reason inline, or write the keys out.
- Brand a primitive that carries a unit or a meaning, so a plain value can't stand in for it. One constructor function holds the only cast.
- Validate untrusted input (environment variables, request bodies, imported user modules) with an ArkType schema at the boundary, not a hand-written type guard.
- Parse outside output into a shape with known keys at the boundary. A `?? ""` fallback where a value is used, for a value the producer always gives, means the boundary didn't validate it.
- A function at a trust boundary takes its input as `unknown`, so the compiler forces validation before use, while the public signature keeps the correct types. Values returned by caller-supplied functions are untrusted too. Keep that code in one place, so the boundary is visible from the file tree. Name a validated value with a `valid` prefix.
- Name an ArkType schema in camelCase ending in `Schema`. Name the type inferred from it in PascalCase, without `Schema`. Derive the type instead of writing an interface next to the schema:

  ```ts
  const hostModuleSchema = type({ default: hostDefinitionSchema })
  type HostModule = typeof hostModuleSchema.infer
  ```

- Write a type by hand when its JSDoc is meant to be read, because a type derived from a schema loses its JSDoc. Being exported doesn't make a type one of these. Declare the schema against it with `type.declare`, so the two can't drift apart.
- Give an option its default in a `.pipe` after `type.declare`, because ArkType only allows a default on a required key, which conflicts with an interface's optional key.
- Pass a derived literal list to a schema with `type.enumerated`, rather than repeating it in a schema string.

### A single source of truth

Write a value once and derive its types from it, so the keys and literals live in one place. A change to the value then cascades through every type that depends on it: `keyof typeof tokenMap`, `(typeof operators)[number]`, `InferValue<typeof parser>`.

- Write a type first only when there's no value to derive it from, such as a function's options, or when its JSDoc is meant to be read.
- Build a union from named parts rather than carving one out of a bigger union.
- Define a subset by its rule over the set it narrows, like "every change but X", rather than listing its members again. When the set grows, the subset follows.
- Keep a type next to the code that produces it. A general module that needs the full union joins the parts with type-only imports. Type-only import cycles are fine.

### Type complexity

Prefer types you'd write by hand. When a design needs type-level tricks to type-check, such as generics that exist only to satisfy the compiler, change the design or accept a slightly looser type.

## Data-driven code

Put per-kind rules in a top-level table keyed by kind, rather than in an if-chain that branches on the kind. The table is where a reader finds the rules, and adding a kind means adding one entry.

```ts
const VALUE_RULES: Record<Value["kind"], ValueRules> = {
  string: { toText: String, style: styleQuoted },
  exit: { toText: (code) => `exit code ${String(code)}`, style: styleItalic },
}
```

- Nest the entries when a kind has several rules. Keep the table flat when each kind has one.
- Give every entry the same signature, so the table stays a plain `Record`. When the kinds carry different data, branch in code and keep only the uniform part in the table, or reshape the data so the kinds share one shape.
- A table holds rules for one axis. A rule that varies along a different axis lives outside it, and the code that applies the table combines the two. The exception is a table of facts about kinds that vary along two independent axes. It can nest by both, so the table is the grid itself and an empty cell is visible. Derive each group's list and type from a path into the table, rather than keeping separate lists beside it.
- Key a table by the fact that decides its values, not by the kind that happens to carry it. When a table keyed by kind repeats the same value across a group of kinds, the kinds share a fact the table should be keyed by. Name the fact, record it once per kind, and key the table by it.
- Type a table keyed by another type's keys as a mapped type, like `{ [K in keyof T]: Reader<T[K]> }`, so a missing entry fails to compile.
- Make each entry the function that does the work, not a wrapper around something worked out before the table runs. When entries only pick their part out of a shared input, move the work into the entries.

## Stages

Separate building data from turning it into output, and both from side effects (functional core, imperative shell).

- Name a function for its stage with a consistent prefix, such as `to*` for data to data, `format*` for data to output, and `print*` for writing it.
- The build stage records facts, never presentation, and that includes its names. The format stage maps those facts to presentation, often through a table.
- Split modules by stage. A self-contained piece that doesn't know about the rest can have its own module.
- Only the outer layer does side effects, like printing, exiting, or writing files.

## Functions

It is generally a goal for code to be broken up into functions so that they are general purpose. However, avoid creating functions for code that is unlikely to be reused. Sometimes a longer function is more readable when the code is a clear sequence of steps.

Avoid creating functions that only rename another call. A one-line function is fine when it names a concept that is reused or passed as a callback. A thin wrapper is also fine when it keeps a family of functions uniform.

Pass the whole context object to a function whose job is mostly to call other functions, even when it uses only one field, because what it calls can change. A helper that every member of a family calls the same way can take it too. Give a function with one specific job only the values it uses.

Shape an input like the type it's a version of. When a function takes a variant of a type the code already has, like one level of a recursive walk, give it the same field names and meanings, so a value of the original type passes straight in. Loosen a field the variant needs to, like a side that can be absent, rather than renaming it or swapping it for something derived from it, like its keys. Pass what describes the call rather than the data, like a walk's depth, as its own parameter.

When several functions play one role, give them one signature, with the context first, and one return shape. When some of them produce something extra, like a warning, every one returns a slot for it, so the caller collects it without knowing which ones produce it.

In a named function, take an object parameter whole and destructure it in the body, not in the parameter list:

```ts
const loadHost = async (hostFile: HostFile): Promise<Result<HostEntry>> => {
  const { name, file } = hostFile
  // ...
}
```

Annotate a return type where it says something the body doesn't: a function other code builds on, or one whose inferred type would be hard to read.

Anonymous functions passed inline, like callbacks to array methods, can destructure their parameters:

```ts
const hostNames = hostFiles.map(({ name }) => name)
```

Try to avoid nested calls. That is, within a given context/task, there should be a primary function that is basically a list of function calls, so the reader can easily understand what is going on based on the function names.

For example:

```ts
const main = () => {
  const file = readFile("path/to/file")
  const parseConfig = parseConfigFile(file)
  const userInput = getUserInput(parseConfig)
  // ...
}
```

In other words, functions should return values to be used by other functions, rather than calling other functions themselves.

There are plenty of exceptions to this rule. Sometimes it makes perfect sense for functions to call other functions.

### Composing functions

When several functions share one type, compose them with a small local `pipe` helper, so the steps read in the order they apply, rather than nesting the calls inside out.

### Arrow functions

Use arrow functions for all functions, including top-level and exported ones:

```ts
export const getGuildEmoji = async (guild: Guild, emojiName: string): Promise<Result<GuildEmoji>> => {
  // ...
}
```

The exceptions are:

- Functions with overloads.
- React components, which use function declarations.
- Code that a tool requires to be a function declaration.

## async/await

- Never use `.then()`, `.catch()`, etc.
- Always use `async`/`await` when possible.
- When a sync callback starts a promise that nothing awaits, mark it with `void`: `(interaction) => void handleInteraction(interaction)`
- Give a function that must return a promise a real `await`, even when it has nothing else to wait on. The lint fix (`oxlint --fix-dangerously`) strips `async` from a function that never awaits and unwraps a returned `Promise.resolve(...)`, which leaves a plain value where the caller's type requires a promise, and `tsc` then refuses it.

## Classes

- Write `public` on every public member, including the constructor.
- Use `#` for private fields and methods: `readonly #apiKey: string`, `#listen()`.
- Use `readonly` when needed.

## Lint Suppressions

Fix the code first. Fixing the code means making it better, not reshaping it until the rule stops matching. When the clearest code trips a rule, like `while (true)` tripping `no-unnecessary-condition` in a polling loop, keep it and suppress the rule inline with the reason. A rewrite that only dodges the rule, like `for (;;)`, an extra variable, or a cast to a wider type, is the same suppression without the reason.

When a rule genuinely doesn't fit, suppress it as narrowly as the hits allow:

1. An inline `// oxlint-disable-next-line <rule> - <reason>` at the violation. This is the default.
2. A top-of-file `// oxlint-disable <rule> <rule> - <reason>` only when one file hits the same rule over and over.
3. A scoped `overrides` block in the lint config (keyed by a file glob) only when many files hit it.
4. A global `rules` override only for a rule that's irrelevant to the whole project.

Give every suppression a reason after `-`:

```ts
// oxlint-disable-next-line typescript/no-unsafe-type-assertion - EXCLUDE drops fields, but operations must return the input type
```

- A block disable that doesn't open the file (`/* oxlint-disable <rule> - <reason> */` around a section) needs a matching `/* oxlint-enable <rule> */` where the section ends.
- Disable comments use the `oxlint-` prefix, not `eslint-`.

## Tests

Prefer sociable tests: call the real code with its real collaborators and real inputs, rather than isolating it with mocks. Mocks add ceremony and test less. Direct tests aren't banned. When a function is itself the API, like in a utility library, testing it directly is the right call.

### Choosing where a test enters

Enter at the highest boundary where a case is easy to set up and its result is easy to see. Move down a level when:

- Reaching the case takes contorted setup.
- The boundary can't produce the input, like another platform's output.
- The logic has many cases of its own.

Don't test a helper directly when its boundary reaches it easily.

As a general rule, don't enter through code that prints or exits, and leave that code to the subprocess tests. There are exceptions, like when a test only needs to spy on one print.

### Subprocess tests

Subprocess tests check that the shipped thing works, by building and running the real artifact. This applies to anything that runs on its own, and a library gets a "pack it and import it" check.

Keep them light, because they're slower. They should cover:

- A happy path that exercises the project's own parser setup.
- The external contract, like exit codes and which stream output goes to.
- Behavior you can only see from outside the process.

Leave out what a dependency does, like argument parsing, and anything an in-process test can reach.

### Refactors

For a refactor meant to change no behavior, capture the program's real output before it and diff it after, with noise like temp paths normalized. Matching tests show what they assert. A matching output shows the rest.

### Coverage

- Measure in-process tests only, and aim for 100%. Subprocess coverage isn't worth its setup, because those tests' assertions already show the code ran.
- Bun only reports files a test loads, so a file no test imports needs no exclusion. It also means 100% says nothing about a file no test imports.
- Keep code that no in-process test reaches to thin wiring. If it gains logic, move the logic into a tested module.
- When a test does load wiring that shouldn't count, exclude it by file rather than by directory.

### Conventions

- Put a test in the `__tests__/` folder beside the module it tests. A test of `file.ts` sits in the `__tests__/` beside `file.ts` and runs the whole module, its parts included. A test of one part, like `file/write.ts`, sits in `file/__tests__/`.
- Import test APIs from `"bun:test"`.
- Register custom matchers with `expect.extend` in the test preload (`src/__tests__/test-setup.ts`), and type them by augmenting `"bun:test"`:

  ```ts
  declare module "bun:test" {
    interface Matchers<T> {
      // your custom matchers
    }
  }
  ```

- Put a test file in a `__tests__/` directory next to the code it tests: `src/hosts/discover.ts` and `src/hosts/__tests__/discover.test.ts`.
- Put helpers and fixtures used by one directory's tests in that same `__tests__/` directory: `src/cli/__tests__/utils.ts`.
- Put shared test setup, such as the test preload, and helpers used across directories in `src/__tests__/`.
- In-process tests read static fixture files from `__tests__/fixtures/`. Use a temp dir (`makeTempDir`, `copyFixture`) only when the test writes files, or for a subprocess test's project.
- Put code a test runs in a real fixture file, not a string, so it's readable and gets type-checked and formatted. Small pieces of test data can stay inline.
- Use `describe` blocks and `it("should ...")` names.
- Prefer `toStrictEqual` over `toEqual`.
- Don't add injection points to production code only for tests. Leave a path untested until the real boundary can be exercised.
- Test runtime validation in-process. When a test has to get invalid input past the types, prefer a cast over `@ts-expect-error`, and use `@ts-expect-error` only when you have to.

## Project tasks

- Project scripts are Bask tasks in `bask.ts`, not `package.json` scripts.
- Check work with `env -u AI_AGENT bunx bask lint`. It applies lint fixes, formats, type-checks, and runs knip and the tests.

## Scripts / Entrypoints

When writing a script or the entrypoint to a program, use the following pattern:

```ts
const doTheThing = async (): Promise<Result> => {
  // ...
}

const main = async (): Promise<number> => {
  const result = await doTheThing()
  if (isErr(result)) {
    console.error(messageChain(result))
    return 1
  }

  return 0
}

process.exitCode = await main()
```

Here, there is a `main` function that is just responsible for calling the main application logic.

- This `main` function should generally only ever call one other function.
- The entry file contains only `main` and the code it calls. Nothing imports the entry file. If something in it needs a test, move it into its own module.
- The entry file is wiring, and subprocess tests exercise it. No in-process test imports it, so it stays out of coverage without an exclusion.
- A long-running app, such as a server or bot, can set itself up with top-level statements instead of a `main` function.
- An executable script's shebang is `#!/usr/bin/env bun`. Code that must run on Node uses `#!/usr/bin/env node`: a shipped `bin` under `engines.node`, and the scripts a Node runtime runs.
