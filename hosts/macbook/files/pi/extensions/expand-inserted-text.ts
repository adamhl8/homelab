import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { CustomEditor } from "@earendil-works/pi-coding-agent"

const PASTE_START = "\u001B[200~"
const PASTE_END = "\u001B[201~"

/**
 * Keeps long text from other extensions, like dictation from Pi Voice, from collapsing into a paste marker. Pi inserts
 * that text as if it were pasted, and collapses long pastes.
 */
const expandInsertedText = (ctx: ExtensionContext) => {
  if (ctx.mode !== "tui") return

  // Only a paste from the terminal passes through here before it reaches the editor.
  let terminalInput = ""
  ctx.ui.onTerminalInput((data) => {
    terminalInput = data
    return
  })

  const createPreviousEditor = ctx.ui.getEditorComponent()
  ctx.ui.setEditorComponent((tui, theme, keybindings) => {
    const editor = createPreviousEditor?.(tui, theme, keybindings) ?? new CustomEditor(tui, theme, keybindings)
    const handleInput = editor.handleInput.bind(editor)
    editor.handleInput = (data) => {
      const isInsertedText = data.startsWith(PASTE_START) && data !== terminalInput
      if (!isInsertedText || !editor.insertTextAtCursor) {
        handleInput(data)
        return
      }
      editor.insertTextAtCursor(data.slice(PASTE_START.length, -PASTE_END.length))
    }
    return editor
  })
}

const expandInsertedTextExtension = (pi: ExtensionAPI) => {
  pi.on("session_start", (_event, ctx) => {
    expandInsertedText(ctx)
  })
}

export default expandInsertedTextExtension
