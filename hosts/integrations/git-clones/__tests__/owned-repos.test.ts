import { describe, expect, it } from "bun:test"

import { buildOwnedReposRequest, parseOwnedRepos } from "#hosts/integrations/git-clones/owned-repos.ts"

const buildResponseJson = (repositoryOwner: unknown) => JSON.stringify({ data: { repositoryOwner } })

describe("buildOwnedReposRequest", () => {
  it("should ask for the owner's repos", () => {
    expect(JSON.parse(buildOwnedReposRequest("alice"))).toMatchObject({ variables: { owner: "alice" } })
  })
})

describe("parseOwnedRepos", () => {
  it("should return each repo with its owner", () => {
    const nodes = [{ nameWithOwner: "alice/dotfiles" }, { nameWithOwner: "alice/notes" }]
    const responseJson = buildResponseJson({ repositories: { totalCount: 2, nodes } })

    expect(parseOwnedRepos(responseJson)).toStrictEqual(["alice/dotfiles", "alice/notes"])
  })

  it("should throw when GitHub has more repos than it returned", () => {
    const nodes = [{ nameWithOwner: "alice/dotfiles" }]
    const responseJson = buildResponseJson({ repositories: { totalCount: 101, nodes } })

    expect(() => parseOwnedRepos(responseJson)).toThrow("GitHub returned only 1 of 101 repos")
  })

  it("should throw for an owner that doesn't exist", () => {
    expect(() => parseOwnedRepos(buildResponseJson(undefined))).toThrow("repositoryOwner")
  })
})
