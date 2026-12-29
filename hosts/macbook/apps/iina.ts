import type { Host } from "tsinfra"
import { macosDefaults } from "tsinfra/integrations/macos/defaults"
import { fileHandlers, readInfoPlist, readKnownExtensions } from "tsinfra/integrations/macos/file-handlers"

import { iinaPlugins } from "#hosts/integrations/macos/iina-plugins.ts"
import type { SetupOptions } from "#hosts/lib/setup-options.ts"
import { toIinaExtensions } from "#hosts/macbook/apps/iina/extensions.ts"

const IINA_APP = "/Applications/IINA.app"

/** Installs IINA's plugins, sets its settings, and opens media in it. `needs` is the steps that install IINA. */
export const setupIina = async (h: Host, options: SetupOptions) => {
  const { needs } = options

  await iinaPlugins(h, ["adamhl8/iina-video-cleaner"])

  await macosDefaults(
    h,
    {
      // Keep IINA's toggles as numbers because IINA stores them that way.
      "com.colliderli.iina": {
        // Turn on the plugin installed above, because IINA does that only for plugins it installs itself.
        // IINA stores this one as a boolean.
        "PluginEnabled.com.adamhl8.iina-video-cleaner": true,
        // Show the open panel instead of the welcome window.
        actionAfterLaunch: 1,
        // Show the plugins, picture-in-picture, and settings buttons.
        controlBarToolbarButtons: [7, 2, 0],
        enableThumbnailForRemoteFiles: 1,
        groupSimultaneousOpensInPlaylist: 1,
        // Put the controls at the bottom.
        oscPosition: 2,
        quitWhenNoOpenedWindow: 1,
        recordPlaybackHistory: 0,
        recordRecentFiles: 0,
        // Resize the window to 1.5 times the video's size.
        resizeWindowOption: 3,
        resumeLastPosition: 0,
        showRemainingTime: 1,
        trackAllFilesInRecentOpenMenu: 0,
      },
    },
    { label: "IINA" },
  )

  const importedTypes = await readInfoPlist(h, IINA_APP, "UTImportedTypeDeclarations")
  const extensions = importedTypes === undefined ? [] : toIinaExtensions(importedTypes)
  await fileHandlers(h, { [IINA_APP]: await readKnownExtensions(h, extensions) }, { label: "IINA", needs })
}
