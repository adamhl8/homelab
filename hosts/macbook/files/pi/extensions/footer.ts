// Based on `pi-context-bar` by Thomas van Dongen (MIT): https://github.com/pringled/pi-extensions
// It keeps the footer on one line and hides whatever doesn't fit, so this version wraps instead.
// Switch back to the package once it can wrap, or has a better way to show everything.

import type { ExtensionAPI, ExtensionContext, ReadonlyFooterDataProvider, Theme } from "@earendil-works/pi-coding-agent"
import { SettingsManager } from "@earendil-works/pi-coding-agent"
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui"

const BAR_WIDTH = 20
const WARNING_PERCENT = 50
const ERROR_PERCENT = 80
const THOUSAND = 1000
const MILLION = 1_000_000
const KEY_COLLATOR = new Intl.Collator()
// The key `pi-plan-limits` uses for today's tokens and cost, which `/usage` also shows.
const TODAY_USAGE_KEY = "plan-usage"
// The Nerd Font rotate icon.
const RESET_ICON = "\uF01E"

const WHITESPACE = /\s+/gv

const formatTokens = (tokens: number): string => {
  if (tokens < THOUSAND) return String(tokens)
  if (tokens < MILLION) return `${(tokens / THOUSAND).toFixed(1)}k`
  return `${(tokens / MILLION).toFixed(1)}M`
}

const formatModel = (pi: ExtensionAPI, ctx: ExtensionContext, theme: Theme): string => {
  const { model } = ctx
  if (!model) return theme.fg("accent", "no model")

  const thinking = model.reasoning ? theme.fg("muted", ` · ${pi.getThinkingLevel()}`) : ""
  return theme.fg("accent", `${model.provider}/${model.id}`) + thinking
}

const getUsageColor = (percent: number) => {
  if (percent >= ERROR_PERCENT) return "error"
  if (percent >= WARNING_PERCENT) return "warning"
  return "success"
}

/** Gets how many tokens the context can hold before Pi compacts it, or the whole window when Pi won't. */
const getContextLimit = (pi: ExtensionAPI, ctx: ExtensionContext): number => {
  const contextWindow = ctx.model?.contextWindow ?? 0
  const { enabled, reserveTokens } = SettingsManager.inMemory(pi.getSettings()).getCompactionSettings(ctx.model)
  const hasCompactionLimit = enabled && reserveTokens < contextWindow
  return hasCompactionLimit ? contextWindow - reserveTokens : contextWindow
}

const formatContext = (pi: ExtensionAPI, ctx: ExtensionContext, theme: Theme): string => {
  const limit = getContextLimit(pi, ctx)
  // Pi doesn't know the usage right after compaction, until the next reply.
  const usedTokens = ctx.getContextUsage()?.tokens ?? 0
  const percent = limit > 0 ? Math.min(100, (usedTokens / limit) * 100) : 0

  const color = getUsageColor(percent)
  const filledWidth = Math.round((percent / 100) * BAR_WIDTH)
  const bar = theme.fg(color, "█".repeat(filledWidth)) + theme.fg("dim", "░".repeat(BAR_WIDTH - filledWidth))
  const tokens = theme.fg("mdCode", `${formatTokens(usedTokens)}/${formatTokens(limit)}`)
  const percentage = theme.fg(color, `(${percent.toFixed(0)}%)`)

  return `${theme.fg("muted", "Context: [")}${bar}${theme.fg("muted", "]")} ${tokens} ${percentage}`
}

const formatCost = (ctx: ExtensionContext, theme: Theme): string => {
  let cost = 0
  for (const entry of ctx.sessionManager.getBranch())
    if (entry.type === "message" && entry.message.role === "assistant") cost += entry.message.usage.cost.total

  return theme.fg("success", `$${cost.toFixed(3)}`)
}

/** Lists what other extensions show with `setStatus`, except today's usage, in the same order as Pi's own footer. */
const getStatuses = (footerData: ReadonlyFooterDataProvider): string[] =>
  [...footerData.getExtensionStatuses()]
    .filter(([key]) => key !== TODAY_USAGE_KEY)
    .toSorted(([a], [b]) => KEY_COLLATOR.compare(a, b))
    // Replace the reset symbol from `pi-plan-limits` because Iosevka draws it squished.
    .map(([, status]) => status.replaceAll(WHITESPACE, " ").replaceAll("↻", `${RESET_ICON} `).trim())
    .filter(Boolean)

/** Joins the items into lines, and starts a new line when the next item doesn't fit. */
const wrapItems = (items: string[], separator: string, width: number): string[] => {
  const lines: string[] = []
  let line = ""
  for (const item of items) {
    const extendedLine = line ? line + separator + item : item
    if (line && visibleWidth(extendedLine) > width) {
      lines.push(line)
      line = item
    } else line = extendedLine
  }
  lines.push(line)

  return lines.map((fullLine) => truncateToWidth(fullLine, width))
}

const footerExtension = (pi: ExtensionAPI) => {
  let requestRender: (() => void) | undefined

  pi.on("thinking_level_select", () => {
    requestRender?.()
  })

  pi.on("session_start", (_event, ctx) => {
    if (!ctx.hasUI) return

    ctx.ui.setFooter((tui, theme, footerData) => {
      requestRender = () => {
        tui.requestRender()
      }
      const unsubscribe = footerData.onBranchChange(requestRender)

      return {
        render: (width) => {
          const branch = footerData.getGitBranch()
          const items = [
            formatModel(pi, ctx, theme),
            theme.fg("mdLink", branch ? `⎇ ${branch}` : "no git"),
            formatContext(pi, ctx, theme),
            formatCost(ctx, theme),
            ...getStatuses(footerData),
          ]
          return wrapItems(items, theme.fg("dim", " │ "), width)
        },
        invalidate: () => {
          // `render` caches nothing, so there's nothing to clear.
        },
        dispose: () => {
          unsubscribe()
          requestRender = undefined
        },
      }
    })
  })
}

export default footerExtension
