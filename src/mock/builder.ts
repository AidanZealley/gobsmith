/**
 * The description builder, ported from the prototype's CATS. This one
 * definition drives the controls, the prompt wording, the evidence marks and
 * the warnings.
 */

/** What the research measured about an option. */
export type Evidence = "works" | "unreliable" | "untested"

type Option = { label: string; evidence: Evidence; phrase?: string }
type Step = { label: string; phrase: string }

type Base = {
  id: string
  label: string
  note: string
  on: boolean
  flags?: { id: string; label: string; on: boolean }[]
  intensities?: string[]
}

export type Category =
  | (Base & {
      type: "single"
      value: string
      options?: Option[]
      groups?: Record<string, Option[]>
    })
  | (Base & { type: "multi"; value: string[]; options: Option[] })
  | (Base & { type: "slider"; value: number; steps: Step[] })
  | (Base & { type: "text"; value: string })

export type CategoryState = {
  on: boolean
  value: string | string[] | number
  intensity: number
  custom: string
  flags: Record<string, boolean>
}

export type Builder = Record<string, CategoryState>

const o = (
  label: string,
  evidence: Evidence = "untested",
  phrase?: string
): Option => ({
  label,
  evidence,
  phrase,
})
const steps = (pairs: [string, string][]): Step[] =>
  pairs.map(([label, phrase]) => ({ label, phrase }))

const RANGE: Record<string, string[]> = {
  Male: [
    "very deep bass",
    "bass",
    "bass-baritone",
    "baritone",
    "light baritone",
    "tenor",
    "high tenor",
  ],
  Female: [
    "deep contralto",
    "contralto",
    "low alto",
    "alto",
    "mezzo-soprano",
    "soprano",
    "high soprano",
  ],
  none: [
    "very low-pitched",
    "low-pitched",
    "fairly low-pitched",
    "mid-pitched",
    "fairly high-pitched",
    "high-pitched",
    "very high-pitched",
  ],
}

export const CATEGORIES: Category[] = [
  {
    id: "gender",
    label: "Gender",
    type: "single",
    on: true,
    value: "Male",
    note: "Put it first and keep Reinforce on: without it, pitch or energy words flipped men into women in tests.",
    options: [o("Male", "works"), o("Female", "works"), o("Androgynous")],
    flags: [{ id: "reinforce", label: "Reinforce", on: true }],
  },
  {
    id: "age",
    label: "Age",
    type: "slider",
    on: true,
    value: 4,
    note: "Numbers alone barely change the voice. Age cues help a little.",
    steps: steps([
      ["child", "8 years old, a young child"],
      ["teen", "15 years old"],
      ["20s", "25 years old"],
      ["30s", "35 years old"],
      ["40s", "45 years old"],
      ["50s", "55 years old"],
      ["60s", "65 years old"],
      ["70s", "75 years old"],
      ["80+", "85 years old"],
    ]),
    flags: [{ id: "cues", label: "Add age cues", on: false }],
  },
  {
    id: "range",
    label: "Pitch",
    type: "slider",
    on: true,
    value: 3,
    note: "Singing-range words that follow the gender. Deep and bass work reliably; high steps on a male voice often come out female.",
    steps: [
      "very low",
      "low",
      "medium-low",
      "medium",
      "medium-high",
      "high",
      "very high",
    ].map((label) => ({ label, phrase: "" })),
  },
  {
    id: "timbre",
    label: "Timbre",
    type: "multi",
    on: false,
    value: [],
    intensities: ["slightly", "", "very"],
    note: "Thin and reedy push male voices female. Judge texture by ear.",
    options: [
      "warm",
      "bright",
      "dark",
      "rich and resonant",
      "smooth and velvety",
      "crisp and clear",
      "husky",
      "breathy",
      "gravelly",
      "raspy",
      "smoky",
      "creaky",
      "hoarse",
      "nasal",
      "booming",
    ]
      .map((l) => o(l))
      .concat([o("thin", "unreliable"), o("reedy", "unreliable")]),
  },
  {
    id: "pace",
    label: "Pace",
    type: "slider",
    on: false,
    value: 3,
    note: "Works: “very slow” measured 3.5 words/s, “very fast” 5.2.",
    steps: steps([
      ["very slow", "speaking very slowly, with long pauses"],
      ["slow", "slow pace"],
      ["unhurried", "unhurried pace"],
      ["moderate", "moderate pace"],
      ["brisk", "brisk pace"],
      ["fast", "fast pace"],
      ["very fast", "speaking very fast, rattling the words off"],
    ]),
  },
  {
    id: "volume",
    label: "Volume",
    type: "slider",
    on: false,
    value: 3,
    note: "Whisper only worked on 1 of 3 takes, so generate more takes for it.",
    steps: steps([
      ["whisper", "whispering softly"],
      ["hushed", "speaking in a hushed voice"],
      ["soft", "soft-spoken"],
      ["normal", "normal speaking volume"],
      ["projected", "projecting clearly"],
      ["loud", "speaking loudly"],
      ["shouting", "shouting"],
    ]),
  },
  {
    id: "emotion",
    label: "Emotion",
    type: "single",
    on: false,
    value: "calm",
    intensities: ["slightly", "noticeably", "very"],
    note: "Carries through strongly: excited raised pitch a lot, sad slowed and quietened.",
    groups: {
      Calm: [
        o("neutral", "works"),
        o("calm"),
        o("warm and kind", "works"),
        o("tender"),
        o("reassuring"),
      ],
      Positive: [
        o("cheerful"),
        o("excited", "works"),
        o("playful"),
        o("amused"),
        o("proud"),
        o("confident"),
      ],
      Negative: [
        o("sad", "works"),
        o("melancholy"),
        o("weary"),
        o("anxious"),
        o("nervous"),
        o("fearful"),
        o("irritated"),
        o("angry"),
        o("seething with quiet rage"),
      ],
      Other: [
        o("stern"),
        o("serious"),
        o("dry and sarcastic"),
        o("deadpan"),
        o("awestruck"),
        o("mischievous"),
      ],
    },
  },
  {
    id: "delivery",
    label: "Delivery",
    type: "single",
    on: false,
    value: "conversational",
    note: "How the words are performed. Untested, so listen across a few takes.",
    options: [
      o("conversational", "untested", "in a natural conversational style"),
      o("storyteller", "untested", "like a storyteller by the fire"),
      o("audiobook narrator", "untested", "like an audiobook narrator"),
      o("newsreader", "untested", "like a newsreader"),
      o("radio presenter", "untested", "like a radio presenter"),
      o("documentary narrator", "untested", "like a documentary narrator"),
      o("lecturer", "untested", "like a lecturer"),
      o(
        "customer service",
        "untested",
        "like a friendly customer service agent"
      ),
      o("intimate", "untested", "intimate, close to the microphone"),
      o("theatrical", "untested", "theatrical and dramatic"),
      o("authoritative", "untested", "authoritative"),
      o("hesitant", "untested", "hesitant, with small pauses"),
      o("sing-song", "untested", "with a sing-song intonation"),
    ],
  },
  {
    id: "articulation",
    label: "Articulation",
    type: "multi",
    on: false,
    value: [],
    note: "How clearly words are formed. Untested.",
    options: [
      "crisp enunciation",
      "precise consonants",
      "relaxed and casual",
      "slow drawl",
      "clipped",
      "slightly mumbled",
    ].map((l) => o(l)),
  },
  {
    id: "quirks",
    label: "Speech quirks",
    type: "multi",
    on: false,
    value: [],
    note: "Disfluencies come and go between takes, but the model can produce them.",
    options: [
      "a noticeable stammer",
      "a slight stutter on hard consonants",
      "filler words like “um” and “uh”",
      "occasional hesitations",
      "false starts and self-corrections",
      "short, breathless bursts",
    ].map((l) => o(l)),
  },
  {
    id: "character",
    label: "Character",
    type: "single",
    on: false,
    value: "wise mentor",
    note: "Adds flavour more than control. Use custom wording for “sounds like a …”.",
    options: [
      "kindly grandfather",
      "kindly grandmother",
      "wise mentor",
      "butler",
      "ship's captain",
      "noir detective",
      "cheerful shopkeeper",
      "drill sergeant",
      "librarian",
      "bard",
      "villain",
      "sports commentator",
    ].map((l) => o(l)),
  },
  {
    id: "extra",
    label: "Anything else",
    type: "text",
    on: false,
    value: "",
    note: "Appended to the end. Accent words have no effect: use a recording for accents.",
  },
]

export const initialBuilder = (): Builder =>
  Object.fromEntries(
    CATEGORIES.map((c) => [
      c.id,
      {
        on: c.on,
        value: structuredClone(c.value),
        intensity: 1,
        custom: "",
        flags: Object.fromEntries((c.flags ?? []).map((f) => [f.id, f.on])),
      },
    ])
  )

const an = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`)
const list = (xs: string[]) =>
  xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`

export const optionsOf = (c: Category): Option[] =>
  c.type === "single"
    ? (c.options ?? Object.values(c.groups ?? {}).flat())
    : c.type === "multi"
      ? c.options
      : []

/** Each category's own wording, also shown under the category. */
export function phrase(c: Category, b: Builder): string[] {
  const s = b[c.id]
  if (s.custom && c.type !== "multi" && c.type !== "text") return [s.custom]
  switch (c.id) {
    case "range": {
      const g = b.gender.on ? (b.gender.value as string) : "none"
      const words = RANGE[g] ?? RANGE.none
      return [
        g in RANGE && g !== "none"
          ? `${words[s.value as number]} range`
          : `${words[s.value as number]} voice`,
      ]
    }
    case "timbre": {
      const items = [...(s.value as string[]), ...(s.custom ? [s.custom] : [])]
      if (!items.length) return []
      const i = c.intensities![s.intensity]
      return [`${i ? `${i} ` : ""}${list(items)} timbre`]
    }
    case "emotion":
      return [`${c.intensities![s.intensity]} ${s.value}`]
    case "quirks": {
      const x = [...(s.value as string[]), ...(s.custom ? [s.custom] : [])]
      return x.length ? [`speaks with ${list(x)}`] : []
    }
    case "character":
      return [`sounds like ${an(s.value as string)}`]
  }
  switch (c.type) {
    case "slider":
      return [c.steps[s.value as number].phrase]
    case "single": {
      const opt = optionsOf(c).find((x) => x.label === s.value)
      return [opt?.phrase ?? (s.value as string)]
    }
    case "multi":
      return [...(s.value as string[]), ...(s.custom ? [s.custom] : [])]
    case "text":
      return (s.value as string).trim() ? [(s.value as string).trim()] : []
  }
}

/** What a category is set to, in the builder's own words rather than the prompt's. */
export function valueOf(c: Category, b: Builder): string {
  const s = b[c.id]
  if (s.custom && c.type !== "multi") return s.custom
  switch (c.type) {
    case "slider":
      return c.steps[s.value as number].label
    case "single": {
      const i = c.intensities?.[s.intensity]
      return i ? `${i} ${s.value}` : (s.value as string)
    }
    case "multi": {
      const items = [
        ...(s.value as string[]),
        ...(s.custom ? [s.custom] : []),
      ].join(", ")
      const i = c.intensities?.[s.intensity]
      return i ? `${i} ${items}` : items
    }
    case "text":
      return s.value as string
  }
}

/** One piece of the prompt, and the category it came from. */
export type Segment = { id: string; text: string }

/** The prompt as pieces, so a view can mark which categories a mood changed. */
export function segments(b: Builder): Segment[] {
  // Tag order from the model's README: identity, then the gender
  // reinforcement, then everything else.
  const identity: Segment[] = []
  const rest: Segment[] = []
  for (const c of CATEGORIES) {
    const s = b[c.id]
    if (!s.on) continue
    const into = ["gender", "age", "range"].includes(c.id) ? identity : rest
    const text = phrase(c, b).join(", ")
    if (text) into.push({ id: c.id, text })
    if (c.id === "age" && s.flags.cues) {
      const age = s.value as number
      const cue =
        age >= 6
          ? "aged voice with a slight creak and breathiness"
          : age <= 1
            ? "youthful voice"
            : ""
      if (cue) rest.unshift({ id: "age", text: cue })
    }
  }
  const g = b.gender
  const reinforce =
    g.on && g.flags.reinforce && !g.custom
      ? {
          Male: "with a clearly male, masculine voice",
          Female: "with a clearly female, feminine voice",
          Androgynous: "with a gender-neutral voice",
        }[g.value as string]
      : undefined
  return [
    ...identity,
    ...(reinforce ? [{ id: "gender", text: reinforce }] : []),
    ...rest,
  ]
}

export function compose(b: Builder) {
  const text = segments(b)
    .map((x) => x.text)
    .join(", ")
  return text ? `${text[0].toUpperCase()}${text.slice(1)}.` : ""
}

/** A mood's settings: the base with its overrides on top. */
export const merge = (base: Builder, overrides: Partial<Builder> = {}) =>
  ({ ...base, ...overrides }) as Builder

const same = (a: CategoryState, b: CategoryState) =>
  JSON.stringify(a) === JSON.stringify(b)

/** The categories where a draft differs from the base: what a mood owns. */
export function overridesOf(
  base: Builder,
  draft: Builder,
  ids?: string[]
): Partial<Builder> {
  return Object.fromEntries(
    Object.keys(draft)
      .filter((id) => (!ids || ids.includes(id)) && !same(base[id], draft[id]))
      .map((id) => [id, draft[id]])
  )
}

/** Which categories differ between two builders. */
export const changedIds = (a: Builder, b: Builder) =>
  new Set(Object.keys(b).filter((id) => !same(a[id], b[id])))

export function warnings(b: Builder, prompt: string): string[] {
  const w: string[] = []
  const male = b.gender.on && b.gender.value === "Male"
  if (male && b.range.on && (b.range.value as number) >= 5)
    w.push(
      "High ranges on a male voice often came out female. Step down, or keep Reinforce on and generate more takes."
    )
  if (
    male &&
    b.timbre.on &&
    (b.timbre.value as string[]).some((x) => x === "thin" || x === "reedy")
  )
    w.push("“Thin” and “reedy” push male voices female.")
  if (b.gender.on && !b.gender.flags.reinforce)
    w.push("Without Reinforce, gender flipped on some takes in tests.")
  if (!b.gender.on) w.push("No gender set: expect takes of both genders.")
  if (b.age.on && (b.age.value as number) >= 6 && !b.age.flags.cues)
    w.push(
      "Older ages barely register from the number alone. Turn on age cues."
    )
  if (b.volume.on && b.volume.value === 0)
    w.push("Whisper is unreliable (1 of 3 takes). Generate more takes.")
  if (/accent/i.test(prompt))
    w.push(
      "Accent words have no effect on designed voices. Use a recording instead."
    )
  if (prompt.length > 320)
    w.push(
      "Long prompts were less specific than short tag lists in tests. Consider trimming."
    )
  return w
}

/** What a mood may change: delivery, not identity. */
export const MOOD_CATEGORIES = [
  "emotion",
  "delivery",
  "pace",
  "volume",
  "articulation",
  "quirks",
]

/** The builder state behind the mock "Angry Man" style session. */
export function seethingPreset(): Builder {
  const b = initialBuilder()
  b.age.value = 6
  b.range.value = 0
  b.timbre = { ...b.timbre, on: true, value: ["gravelly", "breathy"] }
  b.emotion = { ...b.emotion, on: true, value: "seething with quiet rage" }
  b.pace = { ...b.pace, on: true, value: 3 }
  return b
}

/** Angry Man's "Boiling over": the same man, louder, faster and angrier. */
export function boilingOverrides(): Partial<Builder> {
  const b = seethingPreset()
  return {
    emotion: { ...b.emotion, value: "angry", intensity: 2 },
    volume: { ...b.volume, on: true, value: 5 },
    pace: { ...b.pace, value: 4 },
  }
}
