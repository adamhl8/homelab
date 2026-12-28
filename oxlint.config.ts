import { oxlintConfig } from "@adamhl8/configs"
import { defineConfig } from "oxlint"

const config = oxlintConfig({
  overrides: [
    // tsinfra and Pi load the default export of a host script or an extension.
    {
      files: ["hosts/*.ts", "hosts/macbook/pi/extensions/*.ts"],
      rules: { "import/no-default-export": "off" },
    },
    // tsinfra steps run one at a time, so awaiting them in a loop is the only way to call them.
    {
      files: ["hosts/*.ts", "hosts/integrations/**/*.ts", "hosts/macbook/*.ts", "hosts/macbook/apps/*.ts"],
      rules: { "no-await-in-loop": "off" },
    },
  ],
})

export default defineConfig(config)
