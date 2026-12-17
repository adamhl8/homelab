import type { Exec } from "tsinfra"

/** Copies `appName` from the `.dmg` at `dmgUrl` into `/Applications`, replacing any copy that's there. */
export const installAppFromDmg = async (exec: Exec, dmgUrl: string, appName: string) => {
  const tempDir = await exec("mktemp -d")
  const env = { DMG: `${tempDir}/app.dmg`, MOUNT: `${tempDir}/mount`, URL: dmgUrl, APP: `${appName}.app` }
  await exec('curl -fsSL -o "$DMG" "$URL"', { env })
  // Answer `yes` because some images, like TinkerTool's, ask to accept a license before they mount.
  await exec('yes | diskutil image attach --mountOptions nobrowse --readOnly --mountPoint "$MOUNT" "$DMG"', { env })
  await exec('rm -rf "/Applications/$APP"', { env })
  await exec('ditto "$MOUNT/$APP" "/Applications/$APP"', { env })
  await exec('diskutil eject "$MOUNT"', { env })
  await exec('rm -rf "$DIR"', { env: { DIR: tempDir } })
}
