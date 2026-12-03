import { CATEGORIES, optionsOf } from "./builder"

/**
 * The composer's trait chips. The builder's categories become phrases that
 * a click adds to the prompt. They don't track what's set: the prompt text is
 * the only state, and you're free to add anything twice.
 */

/** Past this, prompts were less specific than short tag lists in tests. */
export const SOFT_LIMIT = 320
export const MAX_LENGTH = 600

export type Pick = { label: string; phrase: string; group?: string }

export type Trait = {
  id: string
  label: string
  note: string
  picks: Pick[]
  /** Identity goes first, as the model's README orders it. */
  first?: boolean
}

const GENDER: Record<string, string> = {
  Male: "male with a clearly masculine voice",
  Female: "female with a clearly feminine voice",
  Androgynous: "gender-neutral voice",
}

const PITCH = [
  "very low-pitched voice",
  "low-pitched voice",
  "fairly low-pitched voice",
  "mid-pitched voice",
  "fairly high-pitched voice",
  "high-pitched voice",
  "very high-pitched voice",
]

/** The phrase for an option. Commas separate the prompt's pieces, so none inside. */
function wording(
  id: string,
  label: string,
  phrase: string | undefined,
  i: number
) {
  if (id === "gender") return GENDER[label]
  if (id === "range") return PITCH[i]
  if (id === "age") return label === "child" ? "8-year-old child" : phrase!
  if (id === "timbre") return `${label} timbre`
  if (id === "quirks") return `speaks with ${label}`
  if (id === "character")
    return `sounds like ${/^[aeiou]/i.test(label) ? "an" : "a"} ${label}`
  return (phrase ?? label).replace(/,/g, "")
}

export const TRAITS: Trait[] = CATEGORIES.filter((c) => c.type !== "text").map(
  (c) => {
    const picks: Pick[] =
      c.type === "slider"
        ? c.steps.map((s, i) => ({
            label: s.label,
            phrase: wording(c.id, s.label, s.phrase, i),
          }))
        : (c.type === "single" && c.groups
            ? Object.entries(c.groups).flatMap(([group, opts]) =>
                opts.map((o) => ({ ...o, group }))
              )
            : optionsOf(c).map((o) => ({ ...o, group: undefined }))
          )
            // Options the research found unreliable aren't worth suggesting.
            .filter((o) => o.evidence !== "unreliable")
            .map((o, i) => ({
              label: o.label,
              group: o.group,
              phrase: wording(c.id, o.label, o.phrase, i),
            }))
    return {
      id: c.id,
      label: c.id === "quirks" ? "Quirks" : c.label,
      // The removed options' warnings don't apply here.
      note: c.id === "timbre" ? "Judge texture by ear." : c.note,
      picks,
      first: c.id === "gender",
    }
  }
)

/** Add a pick's phrase to the prompt: at the end, or first for identity. */
export function add(text: string, trait: Trait, pick: Pick) {
  const rest = text.trim().replace(/[\s,.]+$/, "")
  const joined = !rest
    ? pick.phrase
    : trait.first
      ? `${pick.phrase}, ${rest[0].toLowerCase()}${rest.slice(1)}`
      : `${rest}, ${pick.phrase}`
  return joined[0].toUpperCase() + joined.slice(1)
}

/** What the research says won't work, read straight from the text. */
export function textWarnings(text: string) {
  return /accent/i.test(text)
    ? ["Accents have no effect on designed voices. Clone a recording instead."]
    : []
}
