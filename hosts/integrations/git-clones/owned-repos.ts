import { type } from "arktype"

// Ask GraphQL instead of the REST API, because one query covers users and organizations, private repos included.
const OWNED_REPOS_QUERY = `query ($owner: String!) {
  repositoryOwner(login: $owner) {
    repositories(first: 100, ownerAffiliations: OWNER, isArchived: false, isFork: false) {
      totalCount
      nodes { nameWithOwner }
    }
  }
}`

const ownedReposSchema = type("string.json.parse").to({
  data: {
    repositoryOwner: {
      repositories: { totalCount: "number", nodes: type({ nameWithOwner: "string" }).array() },
    },
  },
})

/** Builds the body of a request to GitHub's GraphQL API for `owner`'s repos, without archived ones and forks. */
export const buildOwnedReposRequest = (owner: string) =>
  JSON.stringify({ query: OWNED_REPOS_QUERY, variables: { owner } })

/** Returns the repos in the response to `buildOwnedReposRequest`, like `alice/dotfiles`. */
export const parseOwnedRepos = (responseJson: string) => {
  const { data } = ownedReposSchema.assert(responseJson)
  const { totalCount, nodes } = data.repositoryOwner.repositories
  // Fail instead of leaving repos out, because GitHub returns at most 100 at a time.
  if (totalCount > nodes.length) throw new Error(`GitHub returned only ${nodes.length} of ${totalCount} repos`)
  return nodes.map(({ nameWithOwner }) => nameWithOwner)
}
