import type { Host } from "tsinfra"
import { PRIVATE_DIRECTORY_MODE, PRIVATE_FILE_MODE } from "tsinfra"

import { linkFiles } from "#hosts/integrations/files.ts"
import { MACBOOK } from "#hosts/lib/paths.ts"

const AWS = `${MACBOOK}/aws`

/** Links the AWS profiles. */
export const setupAws = async (h: Host) => {
  await h.dir("~/.aws", { mode: PRIVATE_DIRECTORY_MODE })

  // Use owner-only for both because `aws configure` creates them 600.
  await linkFiles(h, {
    "~/.aws/config": { source: `${AWS}/config`, mode: PRIVATE_FILE_MODE },
    "~/.aws/credentials": { source: `${AWS}/credentials`, mode: PRIVATE_FILE_MODE },
  })
}
