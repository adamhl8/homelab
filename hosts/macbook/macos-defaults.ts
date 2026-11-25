import type { MacosDefaults } from "#hosts/integrations/macos/defaults/value.ts"
import { data } from "#hosts/integrations/macos/defaults/value.ts"

// Hold Cmd. Set both because AltTab reads the shortcut from `secureData`, an archive of it.
const ALT_TAB_HOLD_COMMAND = {
  string: "⌘",
  secureData: data(
    "YnBsaXN0MDDUAQIDBAUGBwpYJHZlcnNpb25ZJGFyY2hpdmVyVCR0b3BYJG9iamVjdHMSAAGGoF8QD05TS2V5ZWRBcmNoaXZlctEICVRyb290gAGmCwwZGhscVSRudWxs1g0ODxAREhMUFRQXGF1tb2RpZmllckZsYWdzXxAbY2hhcmFjdGVyc0lnbm9yaW5nTW9kaWZpZXJzViRjbGFzc1pjaGFyYWN0ZXJzV2tleUNvZGVXdmVyc2lvboAEgACABYAAgAOAAlExEf//EgAQAADSHR4fIFokY2xhc3NuYW1lWCRjbGFzc2VzWlNSU2hvcnRjdXSiHyFYTlNPYmplY3QACAARABoAJAApADIANwBJAEwAUQBTAFoAYABtAHsAmQCgAKsAswC7AL0AvwDBAMMAxQDHAMkAzADRANYA4QDqAPUA+AAAAAAAAAIBAAAAAAAAACIAAAAAAAAAAAAAAAAAAAEB",
  ),
}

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
  "com.jordanbaird.Ice": {
    AutoRehide: false,
    EnableAlwaysHiddenSection: false,
    HideApplicationMenus: true,
    IceBarLocation: 0,
    ItemSpacingOffset: -8,
    RehideInterval: 15,
    RehideStrategy: 0,
    ShowAllSectionsOnUserDrag: true,
    ShowIceIcon: true,
    ShowOnClick: true,
    ShowOnHover: false,
  },
  // Keep AltTab's values as strings because AltTab writes string-typed defaults.
  "com.lwouis.alt-tab-macos": {
    holdShortcut: ALT_TAB_HOLD_COMMAND,
    holdShortcut2: ALT_TAB_HOLD_COMMAND,
    menubarIconShown: "false",
    showHiddenWindows: "2",
    showHiddenWindows2: "2",
    showMinimizedWindows: "2",
    showMinimizedWindows2: "2",
    spacesToShow: "1",
    spacesToShow2: "1",
    updatePolicy: "2",
  },
  "cc.ffitch.shottr": {
    // Capture any window with Cmd-Shift-3.
    KeyboardShortcuts_anyWindow: '{"carbonModifiers":768,"carbonKeyCode":20}',
    // Capture an area with Cmd-Shift-4.
    KeyboardShortcuts_area: '{"carbonKeyCode":21,"carbonModifiers":768}',
    KeyboardShortcuts_fullscreen: false,
    // Copy text from the screen with Ctrl-Opt-Cmd-O.
    KeyboardShortcuts_ocr: '{"carbonKeyCode":31,"carbonModifiers":6400}',
    // Start a scrolling capture with Opt-Shift-4.
    KeyboardShortcuts_scrolling: '{"carbonKeyCode":21,"carbonModifiers":2560}',
    afterGrabCopy: true,
    afterGrabSave: true,
    afterGrabShow: false,
    cmdQAction: "close",
    copyOnEsc: true,
    defaultColor: "#FF0C01",
    defaultFolder: "/Users/adam/Documents",
    notificationType: "custom",
    ocrRemoveBreaks: false,
    saveOnEsc: false,
    showMenubarIcon: 1,
    thumbnailClosing: "manual",
    uploadMode: "none",
    windowShadow: "transparent",
  },
  "com.binarynights.ForkLift": {
    // Open terminals in Ghostty.
    TerminalApplication: 5,
    alwaysShowTabbar: true,
    handleArchives: false,
    listViewAlternatingBackground: true,
    restoreTabs: false,
  },
  "com.colliderli.iina": {
    // Show the open panel instead of the welcome window.
    actionAfterLaunch: 1,
    enableAdvancedSettings: 1,
    // Use "auto copy" decoding.
    hardwareDecoder: 2,
    quitWhenNoOpenedWindow: true,
    recordPlaybackHistory: false,
    recordRecentFiles: false,
    showRemainingTime: true,
  },
  "com.sindresorhus.Menu-Bar-Calendar": {
    menuBarIcon: "date",
    useGoogleCalendar: true,
  },
  "com.sindresorhus.Pure-Paste": {
    // Clear formatting with Opt-Cmd-V.
    KeyboardShortcuts_clearFormatting: '{"carbonModifiers":2304,"carbonKeyCode":9}',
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
  },
  currentHost: {
    "com.apple.screensaver": {
      idleTime: 0,
    },
  },
} satisfies MacosDefaults
