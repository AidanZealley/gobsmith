/**
 * What the research found about describing a voice, as categories of options
 * with how well each worked. The composer's trait chips are made from these
 * (see phrases.ts).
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

export const optionsOf = (c: Category): Option[] =>
  c.type === "single"
    ? (c.options ?? Object.values(c.groups ?? {}).flat())
    : c.type === "multi"
      ? c.options
      : []
