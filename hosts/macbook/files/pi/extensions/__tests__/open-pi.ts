import { once } from "node:events"

import bun, { stripANSI } from "bun"

import type { PiOptions } from "#hosts/macbook/files/pi/extensions/__tests__/prepare-pi.ts"
import { preparePi } from "#hosts/macbook/files/pi/extensions/__tests__/prepare-pi.ts"

/** Big enough that nothing wraps or scrolls away, even after a few resizes. */
const COLUMNS = 200
const ROWS = 200

/** The end of Pi's welcome text. Pi draws it once it takes input, and an Enter before that gets lost. */
const READY_TEXT = "[Extensions]"
/** The model's name in Pi's footer, which is the last thing on the screen. */
const FOOTER_TEXT = "scripted"

/** Opens a real Pi in a terminal of its own, to see what it draws. */
export const openPi = async (options: PiOptions) => {
  const events = new EventTarget()
  const decoder = new TextDecoder()
  let output = ""

  const { command, cwd, env, model } = await preparePi(options)
  const pi = bun.spawn(command, {
    cwd,
    env,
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

  const waitFor = async (text: string) => {
    // oxlint-disable-next-line no-await-in-loop - Each check has to wait for more output
    while (!stripANSI(output).includes(text)) await once(events, "output")
  }
  await waitFor(READY_TEXT)

  let columns = COLUMNS
  /** Resizes the terminal to see everything that's on the screen, because Pi only draws what changed. */
  const redraw = async () => {
    output = ""
    columns -= 1
    pi.terminal?.resize(columns, ROWS)
    // Wait for the top of the screen too, because an earlier change to the footer can still arrive.
    await waitFor(READY_TEXT)
    await waitFor(FOOTER_TEXT)
    return stripANSI(output)
  }

  return {
    waitFor,
    waitUntilGone: async (text: string) => {
      let screen = await redraw()
      // oxlint-disable-next-line no-await-in-loop - Each check has to wait for Pi to draw the screen again
      while (screen.includes(text)) screen = await redraw()
    },
    send: (message: string) => {
      pi.terminal?.write(message)
      pi.terminal?.write("\r")
    },
    [Symbol.asyncDispose]: async () => {
      pi.kill()
      await pi.exited
      pi.terminal?.close()
      await model.stop()
    },
  }
}
