import { once } from "node:events"

import bun, { stripANSI } from "bun"

import type { PiOptions } from "#hosts/macbook/files/pi/extensions/__tests__/prepare-pi.ts"
import { preparePi } from "#hosts/macbook/files/pi/extensions/__tests__/prepare-pi.ts"

/** A size at which nothing wraps or scrolls away. */
const COLUMNS = 200
const ROWS = 200

/** The end of Pi's welcome text. Pi draws it once it takes input, and an Enter before that gets lost. */
const READY_TEXT = "[Extensions]"
/** The model's name in Pi's footer, which is the last thing on the screen. */
const FOOTER_TEXT = "scripted"

const CLEAR_SCREEN = "\u001B[2J"
// oxlint-disable-next-line no-control-regex regexp/hexadecimal-escape regexp/unicode-escape - Pi starts each row with an escape sequence, and `unicorn/no-hex-escape` bans the `\x1B` that `regexp/hexadecimal-escape` wants
const ROW_START = /\u001B\[\d+;1H/v

/** Opens a real Pi in a terminal of its own, to see what it draws. */
export const openPi = async (options: PiOptions) => {
  const events = new EventTarget()
  const decoder = new TextDecoder()
  let output = ""

  const { command, cwd, env, model } = await preparePi(options)
  const pi = bun.spawn(command, {
    cwd,
    // Turn on truecolor, because the tests check exact colors.
    env: { ...env, COLORTERM: "truecolor" },
    // Leave creating the terminal to `spawn`, because Pi doesn't notice a resize of one that's passed in.
    terminal: {
      cols: COLUMNS,
      rows: ROWS,
      data: (_terminal, data) => {
        output += decoder.decode(data, { stream: true })
        events.dispatchEvent(new Event("output"))
      },
    },
  })

  const waitUntil = async (isReached: () => boolean) => {
    // oxlint-disable-next-line no-await-in-loop - Each check has to wait for more output
    while (!isReached()) await once(events, "output")
  }
  const waitFor = async (text: string) => waitUntil(() => stripANSI(output).includes(text))
  await waitFor(READY_TEXT)

  let columns = COLUMNS
  /** Resizes the terminal to see everything that's on the screen, because Pi only draws what changed. */
  const redraw = async () => {
    output = ""
    // Switch between two widths, so that the terminal never gets too narrow for the text.
    columns = columns === COLUMNS ? COLUMNS - 1 : COLUMNS
    pi.terminal?.resize(columns, ROWS)
    // Start at the last time Pi cleared the screen, because the end of an earlier drawing can come before it.
    const getLastDrawing = () => output.split(CLEAR_SCREEN).at(-1) ?? ""
    // Wait for the top of the screen too, because an earlier change to the footer can still arrive.
    await waitUntil(() => {
      const text = stripANSI(getLastDrawing())
      return text.includes(READY_TEXT) && text.includes(FOOTER_TEXT)
    })
    return getLastDrawing()
  }

  const write = (text: string) => {
    pi.terminal?.write(text)
  }

  return {
    waitFor,
    waitForMatch: async (pattern: RegExp) => {
      await waitUntil(() => pattern.test(output))
      return pattern.exec(output)?.[0]
    },
    waitUntilGone: async (text: string) => {
      let screen = await redraw()
      // oxlint-disable-next-line no-await-in-loop - Each check has to wait for Pi to draw the screen again
      while (stripANSI(screen).includes(text)) screen = await redraw()
    },
    readRows: async () => {
      const screen = await redraw()
      return { columns, rows: screen.split(ROW_START) }
    },
    write,
    send: (message: string) => {
      write(message)
      write("\r")
    },
    [Symbol.asyncDispose]: async () => {
      pi.kill()
      await pi.exited
      pi.terminal?.close()
      await model.stop()
    },
  }
}
