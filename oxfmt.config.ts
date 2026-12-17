import { oxfmtConfig } from "@adamhl8/configs"
import { defineConfig } from "oxfmt"

// Leave the saved web pages as the sites served them, because the tests parse their markup.
const config = oxfmtConfig({ ignorePatterns: ["**/__tests__/fixtures/**/*.html"] })

export default defineConfig(config)
