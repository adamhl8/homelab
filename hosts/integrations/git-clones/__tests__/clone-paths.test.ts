import { describe, expect, it } from "bun:test"

import { resolveClonePaths, toGlobOwners } from "#hosts/integrations/git-clones/clone-paths.ts"

const OWNED_REPOS = ["alice/dotfiles", "alice/notes", "alice/scratch"]

describe("toGlobOwners", () => {
  it("should return each glob's owner once, and none for a repo listed by name", () => {
    const clonePaths = { "alice/*": "~/dev/*", "alice/lint-*": "~/lint/*", "acme/*": "~/acme/*", "bob/site": "~/site" }

    expect(toGlobOwners(clonePaths)).toStrictEqual(["alice", "acme"])
  })
})

describe("resolveClonePaths", () => {
  it("should put each repo a glob matches at the path with its name", () => {
    expect(resolveClonePaths({ "alice/*": "~/dev/*" }, OWNED_REPOS, [])).toStrictEqual({
      "alice/dotfiles": "~/dev/dotfiles",
      "alice/notes": "~/dev/notes",
      "alice/scratch": "~/dev/scratch",
    })
  })

  it("should leave out another owner's repos", () => {
    expect(resolveClonePaths({ "acme/*": "~/acme/*" }, [...OWNED_REPOS, "acme/site"], [])).toStrictEqual({
      "acme/site": "~/acme/site",
    })
  })

  it("should leave out excluded repos", () => {
    const resolvedPaths = resolveClonePaths({ "alice/*": "~/dev/*" }, OWNED_REPOS, ["alice/scratch"])

    expect(Object.keys(resolvedPaths)).toStrictEqual(["alice/dotfiles", "alice/notes"])
  })

  it("should use the path of a repo listed by name over a glob's, in any order", () => {
    const clonePaths = { "alice/notes": "~/notes", "alice/*": "~/dev/*" }

    expect(resolveClonePaths(clonePaths, OWNED_REPOS, [])["alice/notes"]).toBe("~/notes")
  })

  it("should keep a repo listed by name that no glob matches", () => {
    expect(resolveClonePaths({ "bob/site": "~/site" }, OWNED_REPOS, [])).toStrictEqual({ "bob/site": "~/site" })
  })

  it("should throw when a glob's path has no place for the repo's name", () => {
    expect(() => resolveClonePaths({ "alice/*": "~/dev" }, OWNED_REPOS, [])).toThrow(
      "The path for 'alice/*' needs a '*' for the repo's name",
    )
  })
})
