import { Buffer } from "node:buffer"

import type { Host } from "tsinfra"
import { data, macosDefaults } from "tsinfra/integrations/macos/defaults"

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

/** Sets CameraController's webcam profile. */
export const setupCameraController = async (h: Host) => {
  const profiles = Buffer.from(JSON.stringify(CAMERA_PROFILES)).toString("base64")
  await macosDefaults(
    h,
    {
      "com.itaysoft.CameraController": {
        profiles: data(profiles),
      },
    },
    { label: "CameraController" },
  )
}
