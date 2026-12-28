import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui"

export const wrapItems = (items: string[], separator: string, width: number): string[] => {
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
