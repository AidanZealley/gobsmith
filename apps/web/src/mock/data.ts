import {
  boilingOverrides,
  compose,
  merge,
  seethingPreset,
  type Builder,
} from "./builder"

/**
 * Mock data for the design variants. The audio is real (from the prototype's
 * studio/data), the similarity numbers are placeholders.
 */

export type Source =
  | {
      kind: "designed"
      description: string
      seed: number
      /** The builder settings, for voices made with the builder. Owns the identity. */
      builder?: Builder
    }
  | { kind: "recorded" }

/** One clip of a voice: the reference the clone model reads from. */
export type Mood = {
  id: string
  name: string
  src: string
  transcript: string
  seconds: number
  /** Speaker similarity to the voice's default mood. Placeholder in mocks. */
  similarity?: number
  /** For designed moods made with the builder: only the settings this mood changes from the default. */
  overrides?: Partial<Builder>
  /** For designed voices: the full description its active take was made from. */
  prompt?: string
  /**
   * For moods: the base voice's take this mood's take was made against. When
   * the base voice changes, the mood needs recasting.
   */
  rootTakeId?: string
  /**
   * The clip this mood uses: a take from one of the voice's rounds, or a
   * sentence from one of its recordings. Null until one is picked: the mood
   * is still a draft.
   */
  takeId: string | null
}

/**
 * A recording, cut into sentences by the transcript's timestamps. The ones
 * that make a good reference (5–15 s, one speaker, clean) are candidates.
 */
export type Recording = {
  id: string
  moodId: string
  /** Its place in the mood's history: R1, R2… */
  n: number
  source: "upload" | "mic"
  name: string
  seconds: number
  sentences: Sentence[]
  /** Still being transcribed and cut. */
  pending?: boolean
}

export type Sentence = {
  id: string
  text: string
  /** Where it sits in the recording, in seconds. */
  start: number
  end: number
  /** Candidates only: the cut clip and its similarity to the base voice. */
  clip?: { src: string; similarity: number }
}

/** One send from the composer: a prompt for one mood, and the takes it made. */
export type Round = {
  id: string
  moodId: string
  /** Its place in the mood's history (V1, V2…), fixed when it's sent. */
  n: number
  prompt: string
  /** What the takes say. */
  line: string
  /** Pinned from an earlier take, so these takes stay close to it. */
  seed: number | null
  takes: Take[]
  /** Takes still generating. */
  pending: number
}

/** A person. Its first mood is the base voice, which the others are made from. */
export type Voice = {
  id: string
  name: string
  source: Source
  moods: Mood[]
  createdAt: string
  /** Pinned to the Favourites tab. */
  favourite?: boolean
  /** Designed voices: every round ever sent, across its moods, oldest first. */
  rounds: Round[]
  /** Recorded voices: every recording, across its moods, oldest first. */
  recordings: Recording[]
}

/** One generated audition clip, not yet kept. */
export type Take = {
  id: string
  /** Its place in the session, fixed when it's made. */
  n: number
  src: string
  seconds: number
  seed: number
  description: string
  line: string
}

const NARRATOR_LINE =
  "Right then, let me have a look at that for you. There are a few things here worth knowing, and none of them are anything to worry about."

export const RAGE_DESCRIPTION =
  "Male, 60 years old, deep bass range, quiet seething rage, gravelly breathy timbre, fairly steady pace, calm delivery."

/** A voice as written below, before its history is filled in. */
type Seed = Omit<Voice, "rounds" | "recordings" | "moods"> & {
  moods: Omit<Mood, "takeId">[]
}

const seeds: Seed[] = [
  {
    id: "deep-narrator",
    name: "Deep Narrator",
    source: {
      kind: "designed",
      description:
        "Male, 45 years old, very deep bass range, with a clearly male, masculine voice, gravelly, smoky and hoarse timbre, soft-spoken, noticeably dry and sarcastic, like a storyteller by the fire, slow drawl, sounds like a villain.",
      seed: 517930775,
    },
    moods: [
      {
        id: "base",
        name: "Base voice",
        src: "/audio/voices/deep-narrator/default.wav",
        transcript: NARRATOR_LINE,
        seconds: 9.3,
      },
    ],
    createdAt: "2 Dec",
  },
  {
    id: "angry-man",
    name: "Angry Man",
    favourite: true,
    source: {
      kind: "designed",
      description: compose(seethingPreset()),
      seed: 126734250,
      builder: seethingPreset(),
    },
    moods: [
      {
        id: "base",
        name: "Base voice",
        src: "/audio/voices/angry-man/default.wav",
        transcript: "Get fucking fucked you fucking shitbag!",
        seconds: 2.8,
      },
      {
        id: "boiling-over",
        name: "Boiling over",
        src: "/audio/takes/1202-145954-48c2.wav",
        transcript: "Get fucking fucked you fucking shitbag!",
        seconds: 4.4,
        similarity: 0.58,
        overrides: boilingOverrides(),
      },
    ],
    createdAt: "2 Dec",
  },
  {
    id: "northern-male",
    name: "Northern Male",
    favourite: true,
    source: { kind: "recorded" },
    moods: [
      {
        id: "base",
        name: "Base voice",
        src: "/audio/voices/northern-male-dataset/default.wav",
        transcript:
          "It is ten degrees with a thunderstorm in Leicester. Messages from Libby and 1 other update. You have emails from Zak.",
        seconds: 9.8,
      },
      {
        id: "storytelling",
        name: "Storytelling",
        src: "/audio/voices/northern-male-dataset/alt.wav",
        transcript:
          "Throughout the centuries people have explained the rainbow in various ways. Some have accepted it as a miracle without physical explanation.",
        seconds: 11.8,
        similarity: 0.71,
      },
    ],
    createdAt: "2 Dec",
  },
  {
    id: "scottish-female",
    name: "Scottish Female",
    source: { kind: "recorded" },
    moods: [
      {
        id: "base",
        name: "Base voice",
        src: "/audio/voices/scottish-female-dataset/default.wav",
        transcript:
          "It is fifteen degrees and partly sunny in Portsmouth. It is fourteen degrees with rain in Glasgow.",
        seconds: 10.6,
      },
      {
        id: "storytelling",
        name: "Storytelling",
        src: "/audio/voices/scottish-female-dataset/alt.wav",
        transcript:
          "People look but no one ever finds it. Throughout the centuries people have explained the rainbow in various ways.",
        seconds: 10.1,
        similarity: 0.68,
      },
    ],
    createdAt: "2 Dec",
  },
  {
    id: "irish-male",
    name: "Irish Male",
    source: { kind: "recorded" },
    moods: [
      {
        id: "base",
        name: "Base voice",
        src: "/audio/voices/irish-male-dataset/default.wav",
        transcript:
          "It is fifteen degrees and partly sunny in Portsmouth. It is fourteen degrees with a storm in Belfast.",
        seconds: 10.9,
      },
      {
        id: "brisk",
        name: "Brisk",
        src: "/audio/voices/irish-male-dataset/alt.wav",
        transcript:
          "It is fifteen degrees with showers in Aberdeen. It is eleven degrees and partly sunny in Swansea.",
        seconds: 11.4,
        similarity: 0.64,
      },
    ],
    createdAt: "2 Dec",
  },
  {
    id: "old-scot",
    name: "Old Scot",
    source: {
      kind: "designed",
      description:
        "A warm, low, slightly gravelly older Scottish man, unhurried.",
      seed: 0,
    },
    moods: [
      {
        id: "base",
        name: "Base voice",
        src: "/audio/voices/scot-experiment/default.wav",
        transcript: NARRATOR_LINE,
        seconds: 7.8,
      },
    ],
    createdAt: "2 Dec",
  },
]

const TAKE_FILES: [string, number, number][] = [
  ["1202-143823-da49", 3.76, 1139666174],
  ["1202-143825-c0f4", 3.2, 2082115819],
  ["1202-143827-e90a", 3.28, 21832062],
  ["1202-143829-e367", 2.8, 126734250],
  ["1202-145949-bf78", 3.44, 1782579156],
  ["1202-145951-bcfb", 3.28, 1745353566],
  ["1202-145954-48c2", 4.4, 1771371097],
  ["1202-145956-f69b", 3.52, 746845672],
]

/** Real takes from one casting session, used as the mock "generator". */
export const takePool: Take[] = TAKE_FILES.map(([id, seconds, seed]) => ({
  id,
  n: 0,
  src: `/audio/takes/${id}.wav`,
  seconds,
  seed,
  description: RAGE_DESCRIPTION,
  line: "Get fucking fucked you fucking shitbag!",
}))

/**
 * Mock history: each designed mood gets the round its clip came from, with
 * two other takes beside it, and Angry Man's default an earlier attempt too.
 */
function withHistory(seed: Seed): Voice {
  if (seed.source.kind === "recorded") return withRecordings(seed)
  const root = seed.source
  const rounds: Round[] = []
  let pool = seed.id.length
  const round = (moodId: string, prompt: string, active?: Take) => {
    const others = [0, 1, 2].map((i) => takePool[(pool + i) % takePool.length])
    pool += 3
    const takes = (active ? [active, ...others.slice(0, 2)] : others).map(
      (t, i) => {
        const id = `${seed.id}-${rounds.length + 1}-${i + 1}`
        // The active clip keeps its own address: the mood plays it too.
        const src = active && i === 0 ? t.src : `${t.src}?take=${id}`
        return { ...t, id, src, n: i + 1, description: prompt }
      }
    )
    rounds.push({
      id: `${seed.id}-${rounds.length + 1}`,
      moodId,
      n: rounds.filter((r) => r.moodId === moodId).length + 1,
      prompt,
      line: takes[0].line,
      seed: null,
      takes,
      pending: 0,
    })
    return takes[0].id
  }
  if (seed.id === "angry-man")
    round("base", "Male, 60 years old, deep bass range, gravelly timbre, angry")
  const moods = seed.moods.map((m, i) => {
    const prompt =
      i === 0 || !root.builder
        ? root.description
        : compose(merge(root.builder, m.overrides))
    const clip: Take = {
      id: "",
      n: 0,
      src: m.src,
      seconds: m.seconds,
      seed: i === 0 ? root.seed : 0,
      description: prompt,
      line: m.transcript,
    }
    return { ...m, prompt, takeId: round(m.id, prompt, clip) }
  })
  return {
    ...seed,
    moods: moods.map((m, i) =>
      i === 0 ? m : { ...m, rootTakeId: moods[0].takeId }
    ),
    rounds,
    recordings: [],
  }
}

/** Mock recordings: each mood's clip cut from a longer take, among filler. */
function withRecordings(seed: Seed): Voice {
  const recordings: Recording[] = []
  const add = (
    moodId: string,
    name: string,
    parts: Part[],
    source: Recording["source"] = "upload"
  ) => {
    const n = recordings.filter((r) => r.moodId === moodId).length + 1
    const r = cutRecording(
      `${seed.id}-r${recordings.length + 1}`,
      moodId,
      n,
      source,
      name,
      parts
    )
    recordings.push(r)
    return r
  }
  const moods = seed.moods.map((m, i) => {
    const r = add(
      m.id,
      i === 0 ? `${seed.id.split("-")[0]}_ref.wav` : `${m.id}.wav`,
      [
        { text: "Right, is this on?" },
        {
          text: m.transcript,
          src: m.src,
          similarity: i === 0 ? 1 : (m.similarity ?? 0.7),
        },
        { text: "Okay, that'll do." },
      ]
    )
    return { ...m, takeId: r.sentences[1].id }
  })
  if (seed.id === "northern-male")
    add(
      "base",
      "Recorded 3 Dec",
      [
        {
          text: seed.moods[1].transcript,
          src: `${seed.moods[1].src}?seg=r2`,
          similarity: 0.78,
        },
        { text: "Sorry, someone's at the door." },
        { text: OTHER_SPEAKER.text, src: OTHER_SPEAKER.src, similarity: 0.31 },
      ],
      "mic"
    )
  return { ...seed, moods, rounds: [], recordings }
}

/** Someone else caught on a recording, for the similarity check to flag. */
const OTHER_SPEAKER = {
  text: "It is fifteen degrees and partly sunny in Portsmouth. It is fourteen degrees with a storm in Belfast.",
  src: "/audio/voices/irish-male-dataset/default.wav?seg=other",
}

type Part = { text: string; src?: string; similarity?: number }

/** Lay sentences out along a recording; ones with a clip are candidates. */
export function cutRecording(
  id: string,
  moodId: string,
  n: number,
  source: Recording["source"],
  name: string,
  parts: Part[]
): Recording {
  let t = 1.2
  const sentences = parts.map((p, i): Sentence => {
    const len = p.src ? 10 + (i % 3) : Math.max(2, p.text.length / 14)
    const s: Sentence = {
      id: `${id}-s${i}`,
      text: p.text,
      start: t,
      end: t + len,
      clip: p.src ? { src: p.src, similarity: p.similarity ?? 0.7 } : undefined,
    }
    t += len + 0.6
    return s
  })
  return { id, moodId, n, source, name, seconds: Math.ceil(t + 1), sentences }
}

/** What the mock "transcribe and cut" finds in a new recording. */
export const NEW_RECORDING: Part[] = [
  { text: "Okay, here goes." },
  {
    text: "It is ten degrees with a thunderstorm in Leicester. Messages from Libby and 1 other update. You have emails from Zak.",
    src: "/audio/voices/northern-male-dataset/default.wav",
    similarity: 0.8,
  },
  {
    text: "Throughout the centuries people have explained the rainbow in various ways. Some have accepted it as a miracle without physical explanation.",
    src: "/audio/voices/northern-male-dataset/alt.wav",
    similarity: 0.66,
  },
  { text: "Was that alright?" },
]

/**
 * Whether a designed mood was made against an older base take. Recorded
 * moods are real recordings of the same person, so they never need it.
 */
export const needsRecast = (voice: Voice, mood: Mood) =>
  voice.source.kind === "designed" &&
  mood.id !== "base" &&
  !!mood.takeId &&
  mood.rootTakeId !== voice.moods[0].takeId

export const voices: Voice[] = seeds.map(withHistory)

/** Placeholder similarity in [0.2, 0.85], stable per pair. */
export function mockSimilarity(a: string, b: string) {
  let h = 0
  for (const c of a + b) h = (h * 31 + c.charCodeAt(0)) | 0
  return 0.2 + (Math.abs(h) % 65) / 100
}

export const SAME_PERSON = 0.45
export const DIFFERENT_PERSON = 0.3

/** A designed voice's settings for one of its moods, if it was made with the builder. */
export function builderOf(voice: Voice, mood: Mood): Builder | null {
  if (voice.source.kind !== "designed" || !voice.source.builder) return null
  return merge(voice.source.builder, mood.overrides)
}
