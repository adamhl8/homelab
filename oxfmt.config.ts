import { oxfmtConfig } from "@adamhl8/configs"
import { defineConfig } from "oxfmt"

const config = oxfmtConfig({
  ignorePatterns: [
    // Leave the saved web pages as the sites served them, because the tests parse their markup.
    "**/__tests__/fixtures/**/*.html",
    // Leave LinearMouse's settings alone, because it writes them back in its own format on every save.
    "hosts/macbook/apps/linearmouse/linearmouse.json",
  ],
})

export default defineConfig(config)
