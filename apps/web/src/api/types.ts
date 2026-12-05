/**
 * The server's voice model, as /api returns it. The server owns all of it;
 * the app only holds TanStack Query's cache of it (see ./voices.ts).
 */

/** Takes and recordings while the GPU works on them, then done or failed. */
export type Status = "pending" | "ready" | "failed"

/** One clip of a voice. The mood with id "base" is the voice itself. */
export type Mood = {
  id: string
  name: string
  /** The take or sentence it uses. Null while it's a draft. */
  clip: string | null
  /** Designed moods: the base clip this mood's clip was chosen against. */
  rootClip: string | null
  /** Selected excerpts used by a recorded mood. */
  referenceClips?: string[]
  referenceFull?: boolean
  created: number
  /** What its clip says, how long it is, and, for takes, how it was made. */
  text: string | null
  seconds: number | null
  seed: number | null
  prompt: string | null
}

/** One send from the composer: a prompt for one mood, and its takes. */
export type Round = {
  id: string
  mood: string
  /** Its place in the mood's history: V1, V2… */
  n: number
  prompt: string
  /** What the takes say. */
  line: string
  /** Pinned from an earlier take. */
  seed: number | null
  /** How freely the model sampled: lower is steadier, higher more varied. */
  temperature: number
  takes: Take[]
}

export type Take = {
  id: string
  n: number
  seed: number
  status: Status
  seconds: number | null
  /** Takes of other moods: how alike it sounds to the base voice. */
  similarity: number | null
}

/** A recording, transcribed and cut into sentences. */
export type Recording = {
  id: string
  mood: string
  /** R1, R2… */
  n: number
  source: "upload" | "mic"
  name: string
  seconds: number
  status: Status
  sentences: Sentence[]
}

export type Sentence = {
  id: string
  text: string
  /** Where it sits in the recording, in seconds. */
  start: number
  end: number
  /** Has audio and can be used in a reference. */
  usable: boolean
  similarity: number | null
}

/** A voice as the library lists it. */
export type VoiceSummary = {
  id: string
  name: string
  kind: "designed" | "recorded"
  lang: string
  favourite: boolean
  sample_text: string | null
  created: number
  /** Base first. */
  moods: Mood[]
}

/** A voice with its whole history. */
export type Voice = VoiceSummary & {
  /** Designed voices: every round, across its moods, oldest first. */
  rounds: Round[]
  /** Recorded voices: every recording, across its moods, oldest first. */
  recordings: Recording[]
}

/** Where a take's, recording's or sentence's audio is served. */
export const audioSrc = (id: string) => `/files/${id}.wav`

export const baseOf = (voice: VoiceSummary) =>
  voice.moods.find((m) => m.id === "base")!

/** Apps can use it once its base voice has a clip. */
/** A cached single-clip mood can predate reference selection. */
export const referenceClipsOf = (mood: Mood) =>
  mood.referenceClips ?? (mood.clip ? [mood.clip] : [])

export const isPublished = (voice: VoiceSummary) => !!baseOf(voice).clip

/**
 * A designed mood chosen against an older base clip. Recorded moods are
 * real recordings of the same person, so they never need it.
 */
export const needsRecast = (voice: VoiceSummary, mood: Mood) =>
  voice.kind === "designed" &&
  mood.id !== "base" &&
  !!mood.clip &&
  mood.rootClip !== baseOf(voice).clip

/** The id apps ask for: the voice's own id for its base, `<voice>.<mood>` for a mood. */
export const speechId = (voice: VoiceSummary, mood: Mood) =>
  mood.id === "base" ? voice.id : `${voice.id}.${mood.id}`

export const SAME_PERSON = 0.45
export const DIFFERENT_PERSON = 0.3
