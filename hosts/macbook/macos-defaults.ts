import { Buffer } from "node:buffer"

import type { MacosDefaults } from "tsinfra/integrations/macos/defaults"
import { data } from "tsinfra/integrations/macos/defaults"

// Hold Cmd. Set both because AltTab reads the shortcut from `secureData`, an archive of it.
const ALT_TAB_HOLD_COMMAND = {
  string: "⌘",
  secureData: data(
    "YnBsaXN0MDDUAQIDBAUGBwpYJHZlcnNpb25ZJGFyY2hpdmVyVCR0b3BYJG9iamVjdHMSAAGGoF8QD05TS2V5ZWRBcmNoaXZlctEICVRyb290gAGlCwwZGhtVJG51bGzWDQ4PEBESExQVFBcUXW1vZGlmaWVyRmxhZ3NfEBtjaGFyYWN0ZXJzSWdub3JpbmdNb2RpZmllcnNWJGNsYXNzWmNoYXJhY3RlcnNXa2V5Q29kZVd2ZXJzaW9ugAOAAIAEgACAAoAAEf//EgAQAADSHB0eH1okY2xhc3NuYW1lWCRjbGFzc2VzWlNSU2hvcnRjdXSiHiBYTlNPYmplY3QIERokKTI3SUxRU1lfbHqYn6qyury+wMLExsnO097n8vUAAAAAAAABAQAAAAAAAAAhAAAAAAAAAAAAAAAAAAAA/g==",
  ),
}

// The webcam profile, which sets the white balance to 4000. CameraController needs every setting in a profile.
// Keep the keys in this order because `macosDefaults` compares the saved bytes.
const CAMERA_PROFILES = [
  {
    settings: {
      zoom: 100,
      brightness: 128,
      sharpness: 128,
      exposureTime: 250,
      focusAuto: true,
      pan: 0,
      backlightCompensation: 0,
      exposureMode: 8,
      saturation: 128,
      whiteBalanceAuto: false,
      gain: 0,
      contrast: 128,
      tilt: 0,
      focus: 0,
      powerline: 2,
      whiteBalance: 4000,
    },
    name: "Default",
    isDefault: false,
  },
]

export const MACOS_DEFAULTS = {
  hotkeys: {
    // Disable this one because AltTab uses the shortcut.
    moveFocusToNextWindow: { enabled: false },
    // Disable the screenshot hotkeys because Shottr takes screenshots instead.
    savePictureOfScreenAsAFile: { enabled: false },
    copyPictureOfScreenToTheClipboard: { enabled: false },
    savePictureOfSelectedAreaAsAFile: { enabled: false },
    copyPictureOfSelectedAreaToTheClipboard: { enabled: false },
    // Disable this one because Raycast uses the shortcut.
    showSpotlightSearch: { enabled: false },
    showFinderSearchWindow: { enabled: false },
    dictation: { enabled: false },
    gameOverlay: { enabled: false },
    // Move this one off its default, Cmd-Shift-Space, because 1Password's Quick Access uses that.
    askSiriAboutActiveWindow: { enabled: true, shortcut: ["control", "option", "command", "`"] },
  },
  NSGlobalDomain: {
    AppleActionOnDoubleClick: "None",
    // Keep the default icon style in its light variant, even though the interface is Dark.
    AppleIconAppearanceTheme: "RegularLight",
    AppleInterfaceStyle: "Dark",
    AppleKeyboardUIMode: 1,
    ApplePressAndHoldEnabled: false,
    AppleShowAllExtensions: true,
    InitialKeyRepeat: 15,
    KeyRepeat: 2,
    NSAutomaticCapitalizationEnabled: false,
    NSAutomaticPeriodSubstitutionEnabled: false,
    NSAutomaticSpellingCorrectionEnabled: false,
    NSFileViewer: "com.binarynights.ForkLift",
    // Show the menu bar's background.
    SLSMenuBarUseBlurredAppearance: true,
    WebAutomaticSpellingCorrectionEnabled: false,
    "com.apple.keyboard.fnState": true,
    "com.apple.swipescrolldirection": false,
    "com.apple.trackpad.forceClick": false,
  },
  // Set both `ActuateDetents` and `ForceSuppressed` because "Force Click and haptic feedback" is stored as the two.
  "com.apple.AppleMultitouchTrackpad": {
    ActuateDetents: 0,
    Clicking: true,
    ForceSuppressed: true,
  },
  "com.apple.driver.AppleBluetoothMultitouch.trackpad": {
    Clicking: true,
  },
  "com.apple.WindowManager": {
    EnableTiledWindowMargins: false,
    EnableTilingByEdgeDrag: false,
    EnableTilingOptionAccelerator: false,
    EnableTopTilingByEdgeDrag: false,
    GloballyEnabled: false,
    HideDesktop: true,
  },
  "com.apple.dock": {
    autohide: true,
    "autohide-delay": 0.2,
    "expose-group-apps": true,
    mineffect: "scale",
    "minimize-to-application": true,
    "show-recents": false,
    showLaunchpadGestureEnabled: false,
    tilesize: 64,
    "wvous-br-corner": 1,
    "wvous-br-modifier": 0,
  },
  "com.apple.finder": {
    NewWindowTarget: "PfAF",
    ShowPathbar: true,
  },
  "com.apple.menuextra.clock": {
    ShowAMPM: true,
    ShowDate: 0,
    ShowDayOfWeek: true,
    TimeAnnouncementsEnabled: false,
  },
  // Keep AltTab's values as strings because AltTab writes string-typed defaults.
  "com.lwouis.alt-tab-macos": {
    // Show titles instead of thumbnails.
    appearanceStyle: "2",
    holdShortcut: ALT_TAB_HOLD_COMMAND,
    holdShortcut2: ALT_TAB_HOLD_COMMAND,
    menubarIconShown: "false",
    showHiddenWindows: "2",
    showHiddenWindows2: "2",
    showMinimizedWindows: "2",
    showMinimizedWindows2: "2",
    // Show the app's name and the window's title.
    showTitles: "2",
    spacesToShow: "1",
    spacesToShow2: "1",
  },
  "cc.ffitch.shottr": {
    // Capture an area with Cmd-Shift-4.
    KeyboardShortcuts_area: '{"carbonModifiers":768,"carbonKeyCode":21}',
    // Capture the full screen with Cmd-Shift-2.
    KeyboardShortcuts_fullscreen: '{"carbonModifiers":768,"carbonKeyCode":19}',
    // Start a scrolling capture with Opt-Shift-4.
    KeyboardShortcuts_scrolling: '{"carbonModifiers":2560,"carbonKeyCode":21}',
    // Capture the active window with Cmd-Shift-3.
    KeyboardShortcuts_window: '{"carbonModifiers":768,"carbonKeyCode":20}',
    afterGrabCopy: true,
    afterGrabSave: true,
    afterGrabShow: false,
    defaultFolder: "/Users/adam/Documents",
    // Hide the splash screen.
    showIntro: 0,
    showMenubarIcon: 0,
  },
  "com.binarynights.ForkLift": {
    // Show only these toolbar items. `teminal` is ForkLift's own spelling.
    "NSToolbar Configuration Toolbar": {
      "TB Item Identifiers": [
        "backForward",
        "refresh",
        "viewMode",
        "groupBy",
        "teminal",
        "NSToolbarFlexibleSpaceItem",
        "search",
      ],
    },
    // Open terminals in Ghostty.
    TerminalApplication: 5,
    alwaysShowTabbar: true,
    cloudSync: false,
    handleArchives: false,
    listViewAlternatingBackground: true,
    listViewNameColumnSizing: true,
    restoreTabs: false,
    // Skip the setup screen, which turns on iCloud sync by default.
    setupDone: true,
  },
  // Keep IINA's toggles as numbers because IINA stores them that way.
  "com.colliderli.iina": {
    // Turn on the plugin `iinaPlugins` installs, because IINA does that only for plugins it installs itself.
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
  "com.itaysoft.CameraController": {
    profiles: data(Buffer.from(JSON.stringify(CAMERA_PROFILES)).toString("base64")),
  },
  "com.lujjjh.LinearMouse": {
    // Check for updates without asking first.
    SUEnableAutomaticChecks: true,
    // Hide the menu bar icon. The value is JSON, so it has its own quotes.
    menuBarVisibilityMode: '"never"',
    // Skip a migration that resets `menuBarVisibilityMode` on the first launch.
    menuBarVisibilityModeMigrationCompleted: true,
    showInDock: false,
  },
  "com.sindresorhus.Menu-Bar-Calendar": {
    menuBarIcon: "date",
    useGoogleCalendar: true,
  },
  "com.sindresorhus.Pure-Paste": {
    // Clear formatting with Opt-Cmd-V.
    KeyboardShortcuts_clearFormatting: '{"carbonKeyCode":9,"carbonModifiers":2304}',
    automaticallyClearFormatting: false,
    hideMenuBarIcon: true,
    trimLeadingAndTrailingWhitespace: true,
  },
  "io.mattgreen.AudioWrangler": {
    prependNewDevices: false,
    showMenuBarIcon: false,
  },
  "io.tailscale.ipn.macsys": {
    HideDockIcon: true,
    TailscaleStartOnLogin: true,
  },
  "ch.protonvpn.mac": {
    // Turn on the kill switch.
    Firewall: true,
    // Turn off NetShield for the `adamhl` account.
    NetShieldadamhl: 0,
  },
  currentHost: {
    NSGlobalDomain: {
      // Halve the space between menu bar items. This takes effect after logging out.
      NSStatusItemSelectionPadding: 8,
      NSStatusItemSpacing: 8,
    },
    "com.apple.screensaver": {
      idleTime: 0,
    },
  },
} satisfies MacosDefaults
