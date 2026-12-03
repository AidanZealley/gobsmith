import * as React from "react"
import {
  cutRecording,
  mockSimilarity,
  NEW_RECORDING,
  takePool,
  voices as initialVoices,
  type Recording,
  type Round,
  type Sentence,
  type Take,
  type Voice,
} from "./data"

/**
 * The one owner of mock state, standing in for the Gobsmith server: the voice
 * library, each voice's history (rounds for designed voices, recordings for
 * recorded ones) and which clip each mood uses. Views read and change it
 * through these actions, as the real UI would through the HTTP API.
 */
type Studio = {
  /** The library: voices and moods with an active clip. Drafts stay out. */
  voices: Voice[]
  /** Any voice by id, drafts included, for the editors. */
  voice: (id: string) => Voice | undefined
  /** A new, empty voice. It joins the library once its base voice has a clip. */
  createDraft: (kind: Voice["source"]["kind"]) => string
  rename: (voiceId: string, name: string) => void
  /** A new, empty mood. It joins the voice once it has a clip. */
  newMood: (voiceId: string, name: string) => string
  /**
   * Designed: send a prompt for one mood, a new round of takes. A pinned seed
   * makes one take (more would be identical). A mood's first take uses the
   * base voice's seed.
   */
  send: (
    voiceId: string,
    moodId: string,
    round: { prompt: string; line: string; seed: number | null }
  ) => void
  moreTakes: (voiceId: string, roundId: string) => void
  /** Designed: the take a mood uses from now on. Apps get it straight away. */
  setActive: (voiceId: string, moodId: string, take: Take) => void
  /** Recorded: add a recording to a mood; it's transcribed and cut into sentences. */
  record: (
    voiceId: string,
    moodId: string,
    source: Recording["source"],
    name: string
  ) => void
  removeRecording: (voiceId: string, recordingId: string) => void
  /** Recorded: the sentence a mood uses as its clip from now on. */
  useSentence: (voiceId: string, moodId: string, sentence: Sentence) => void
  similarity: (voice: Voice, take: Take) => number
  toggleFavourite: (voiceId: string) => void
}

const StudioContext = React.createContext<Studio | null>(null)

let cursor = 0
const stamp = () => `${Date.now().toString(36)}${cursor++}`

function uniqueSlug(name: string, taken: { id: string }[]) {
  const base =
    name.toLowerCase().replace(/\W+/g, "-").replace(/^-|-$/g, "") || "mood"
  let slug = base
  for (let i = 2; taken.some((v) => v.id === slug); i++) slug = `${base}-${i}`
  return slug
}

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [all, setVoices] = React.useState(initialVoices)
  const voices = React.useMemo(
    () =>
      all
        .filter((v) => v.moods[0].takeId)
        .map((v) => ({ ...v, moods: v.moods.filter((m) => m.takeId) })),
    [all]
  )
  const updateVoice = (id: string, change: (v: Voice) => Voice) =>
    setVoices((list) => list.map((v) => (v.id === id ? change(v) : v)))

  /**
   * Mock: a round's takes arrive one by one, like the real model streaming
   * them. Each seed makes one take; null picks a fresh one.
   */
  const fill = (voiceId: string, roundId: string, seeds: (number | null)[]) => {
    const update = (change: (r: Round) => Round) =>
      updateVoice(voiceId, (v) => ({
        ...v,
        rounds: v.rounds.map((r) => (r.id === roundId ? change(r) : r)),
      }))
    update((r) => ({ ...r, pending: r.pending + seeds.length }))
    seeds.forEach((seed, i) =>
      setTimeout(
        () => {
          const base = takePool[cursor++ % takePool.length]
          const id = `${roundId}-${stamp()}`
          update((r) => ({
            ...r,
            pending: r.pending - 1,
            takes: [
              ...r.takes,
              {
                ...base,
                id,
                src: `${base.src}?take=${id}`,
                n: r.takes.length + 1,
                seed: seed ?? base.seed,
                description: r.prompt,
                line: r.line,
              },
            ],
          }))
        },
        900 + i * 700
      )
    )
  }

  /** Point a mood at a clip, and name a draft voice once it has one. */
  const activate = (
    voiceId: string,
    moodId: string,
    clip: Partial<Voice["moods"][number]> & { takeId: string }
  ) =>
    updateVoice(voiceId, (v) => ({
      ...v,
      name: v.name || "Untitled voice",
      moods: v.moods.map((m) => (m.id === moodId ? { ...m, ...clip } : m)),
    }))

  const studio = React.useMemo<Studio>(
    () => ({
      voices,
      voice: (id) => all.find((v) => v.id === id),
      createDraft(kind) {
        const id = `draft-${stamp()}`
        setVoices((list) => [
          {
            id,
            name: "",
            source:
              kind === "designed"
                ? { kind, description: "", seed: 0 }
                : { kind },
            moods: [
              {
                id: "base",
                name: "Base voice",
                src: "",
                transcript: "",
                seconds: 0,
                takeId: null,
              },
            ],
            createdAt: "Just now",
            rounds: [],
            recordings: [],
          },
          ...list,
        ])
        return id
      },
      rename(voiceId, name) {
        updateVoice(voiceId, (v) => ({ ...v, name }))
      },
      newMood(voiceId, name) {
        const voice = all.find((v) => v.id === voiceId)!
        const id = uniqueSlug(name, voice.moods)
        updateVoice(voiceId, (v) => ({
          ...v,
          moods: [
            ...v.moods,
            { id, name, src: "", transcript: "", seconds: 0, takeId: null },
          ],
        }))
        return id
      },
      send(voiceId, moodId, { prompt, line, seed }) {
        const voice = all.find((v) => v.id === voiceId)!
        const id = `${voiceId}-${stamp()}`
        updateVoice(voiceId, (v) => ({
          ...v,
          rounds: [
            ...v.rounds,
            {
              id,
              moodId,
              n: v.rounds.filter((r) => r.moodId === moodId).length + 1,
              prompt,
              line,
              seed,
              takes: [],
              pending: 0,
            },
          ],
        }))
        const rootSeed =
          voice.source.kind === "designed" ? voice.source.seed : null
        fill(
          voiceId,
          id,
          seed !== null
            ? [seed]
            : moodId === "base"
              ? [null, null, null]
              : [rootSeed, null, null]
        )
      },
      moreTakes(voiceId, roundId) {
        fill(voiceId, roundId, [null, null, null])
      },
      setActive(voiceId, moodId, take) {
        const voice = all.find((v) => v.id === voiceId)!
        if (moodId === "base")
          updateVoice(voiceId, (v) => ({
            ...v,
            source: {
              kind: "designed",
              description: take.description,
              seed: take.seed,
            },
          }))
        activate(voiceId, moodId, {
          takeId: take.id,
          prompt: take.description,
          overrides: undefined,
          src: take.src,
          seconds: take.seconds,
          transcript: take.line,
          ...(moodId !== "base" && {
            similarity: mockSimilarity(voiceId, take.id),
            rootTakeId: voice.moods[0].takeId ?? undefined,
          }),
        })
      },
      record(voiceId, moodId, source, name) {
        const voice = all.find((v) => v.id === voiceId)!
        const id = `${voiceId}-${stamp()}`
        const n = voice.recordings.filter((r) => r.moodId === moodId).length + 1
        // Mock: the same clips each time, each at its own address.
        const parts = NEW_RECORDING.map((p) =>
          p.src ? { ...p, src: `${p.src}?seg=${id}` } : p
        )
        const done = cutRecording(id, moodId, n, source, name, parts)
        updateVoice(voiceId, (v) => ({
          ...v,
          recordings: [...v.recordings, { ...done, pending: true }],
        }))
        setTimeout(
          () =>
            updateVoice(voiceId, (v) => ({
              ...v,
              recordings: v.recordings.map((r) => (r.id === id ? done : r)),
            })),
          1800
        )
      },
      removeRecording(voiceId, recordingId) {
        updateVoice(voiceId, (v) => ({
          ...v,
          recordings: v.recordings.filter((r) => r.id !== recordingId),
        }))
      },
      useSentence(voiceId, moodId, s) {
        activate(voiceId, moodId, {
          takeId: s.id,
          src: s.clip!.src,
          seconds: s.end - s.start,
          transcript: s.text,
          similarity: moodId === "base" ? undefined : s.clip!.similarity,
        })
      },
      similarity: (voice, take) => mockSimilarity(voice.id, take.id),
      toggleFavourite(voiceId) {
        updateVoice(voiceId, (v) => ({ ...v, favourite: !v.favourite }))
      },
    }),
    // The actions close over `all`; the rest is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, voices]
  )

  return <StudioContext value={studio}>{children}</StudioContext>
}

export function useStudio() {
  const studio = React.use(StudioContext)
  if (!studio) throw new Error("useStudio needs a StudioProvider")
  return studio
}
