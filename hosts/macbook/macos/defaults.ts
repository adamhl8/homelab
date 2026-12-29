import type { MacosDefaults } from "tsinfra/integrations/macos/defaults"

export const MACOS_DEFAULTS = {
  hotkeys: {
    showFinderSearchWindow: { enabled: false },
    dictation: { enabled: false },
    gameOverlay: { enabled: false },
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
