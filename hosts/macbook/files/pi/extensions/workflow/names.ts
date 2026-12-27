const NAME = /^[\w\-]+$/v

/** Checks that a workflow's or a run's name can be typed as one word, and is safe to use as a file or folder. */
export const isValidName = (name: string): boolean => NAME.test(name)

/** Finds a name whatever its case, because macOS treats `One` and `one` as the same file or folder. */
export const findName = (names: string[], name: string): string | undefined =>
  names.find((candidate) => candidate.toLowerCase() === name.toLowerCase())

/** Suggests nothing for a complete name, because Enter would pick a suggestion instead of running the command. */
export const suggestNames = (names: string[], typedName: string): string[] => {
  if (findName(names, typedName) !== undefined) return []
  return names.filter((name) => name.toLowerCase().startsWith(typedName.toLowerCase()))
}
