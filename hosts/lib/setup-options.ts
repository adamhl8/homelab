import type { StepNeeds } from "tsinfra"

/** The options of a setup function that uses what earlier steps install. */
export interface SetupOptions {
  /** The steps that install what it uses. The plan waits for them instead of failing when something isn't there yet. */
  needs: StepNeeds
}
