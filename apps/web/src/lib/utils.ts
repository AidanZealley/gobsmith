export { cn } from "cn"

/** "1 mood", "2 moods": a number with its noun, pluralised with an s. */
export const count = (n: number, noun: string) =>
  `${n} ${noun}${n === 1 ? "" : "s"}`
