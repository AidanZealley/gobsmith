import * as React from "react"
import { baseOf, speechId, type Mood, type VoiceSummary } from "@/api/types"
import { api, useChange } from "@/api/voices"
import { usePlayer } from "@/components/player"

/**
 * What the voice page knows about a voice: the line it's speaking, and what
 * each mood changes from the base voice.
 */

export const SAMPLE_TEXT =
  "Morning. You've got two meetings today, and the first one has moved to half ten."

type Spoken = { src: string; seconds: number }

/**
 * The line on the page, which mood is saying it, and the lines already
 * spoken. A mood that hasn't said the current line yet asks the server first
 * (the same speech apps get), then plays it.
 */
export function useLine(voice: VoiceSummary) {
  const [draft, setDraft] = React.useState<string | null>(null)
  const saved = voice.sample_text ?? SAMPLE_TEXT
  const text = draft ?? saved
  const change = useChange()
  const [moodId, setMoodId] = React.useState("base")
  const samples = useSamples(voice, text)
  const { moods, srcFor, play } = samples
  const mood = moods.find((m) => m.id === moodId) ?? baseOf(voice)
  return {
    ...samples,
    voice,
    text,
    setText: setDraft,
    canSave: text.trim() !== saved,
    saving: change.isPending,
    save: () =>
      change.mutate(() => api.patchVoice(voice.id, { sample_text: text }), {
        onSuccess: () => setDraft(null),
      }),
    mood,
    src: srcFor(mood),
    seconds: samples.secondsFor(mood),
    play: () => void play(mood),
    /** Save the current mood's line as a wav, speaking it first if need be. */
    async download() {
      const line = await samples.speakMood(mood)
      if (!line) return
      const a = document.createElement("a")
      a.href = line.src
      a.download = `${voice.name} - ${mood.name}.wav`.replaceAll("/", "-")
      a.click()
    },
    playMood(m: Mood) {
      setMoodId(m.id)
      void play(m)
    },
  }
}

export const useVoicePreview = (voice: VoiceSummary) =>
  useSamples(voice, voice.sample_text ?? SAMPLE_TEXT)

function useSamples(voice: VoiceSummary, text: string) {
  const player = usePlayer()
  const lifetime = React.useRef<AbortController | null>(null)
  React.useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [])
  // Spoken lines by mood clip and text, so a new clip or an edit is a new line.
  const [spoken, setSpoken] = React.useState<Map<string, Spoken>>(
    () => new Map()
  )
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const moods = voice.moods.filter((m) => m.clip)
  const key = (m: Mood) => `${m.id}\n${m.clip}\n${voice.lang}\n${text.trim()}`

  /** The mood's line, asking the server for it the first time. */
  const speakMood = async (m: Mood): Promise<Spoken | undefined> => {
    const done = spoken.get(key(m))
    if (done) return done
    const signal = lifetime.current?.signal
    if (!signal || signal.aborted || busy || !m.clip || !text.trim()) return
    setBusy(true)
    setError(null)
    try {
      const line = await speak(speechId(voice, m), text.trim(), signal)
      if (signal.aborted) return
      signal.addEventListener("abort", () => URL.revokeObjectURL(line.src), {
        once: true,
      })
      setSpoken((s) => new Map(s).set(key(m), line))
      return line
    } catch (e) {
      if (!signal.aborted) setError(e instanceof Error ? e.message : String(e))
    } finally {
      if (!signal.aborted) setBusy(false)
    }
  }

  const play = async (m: Mood) => {
    const line = await speakMood(m)
    if (line) player.toggle(line.src)
  }

  return {
    moods,
    srcFor: (m: Mood) => spoken.get(key(m))?.src ?? "",
    secondsFor: (m: Mood) => spoken.get(key(m))?.seconds ?? null,
    busy,
    error,
    play,
    speakMood,
  }
}
export type Line = ReturnType<typeof useLine>

/**
 * Speak a line as wav. The server streams it with an unknown length in its
 * header; once it's all here, the real lengths go in, so the browser can
 * show its duration and seek.
 */
async function speak(
  voice: string,
  input: string,
  signal: AbortSignal
): Promise<Spoken> {
  const res = await fetch("/api/speech", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ voice, input, response_format: "wav" }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error?.message ?? `${res.status} ${res.statusText}`)
  }
  const wav = await res.arrayBuffer()
  const view = new DataView(wav)
  view.setUint32(4, wav.byteLength - 8, true)
  view.setUint32(40, wav.byteLength - 44, true)
  signal.throwIfAborted()
  return {
    src: URL.createObjectURL(new Blob([wav], { type: "audio/wav" })),
    seconds: (wav.byteLength - 44) / (24000 * 2),
  }
}

/**
 * What a mood changes from the base voice in a few words: for designed
 * moods, the parts of its prompt the base prompt doesn't have; for recorded
 * ones, what it says.
 */
export function moodGist(voice: VoiceSummary, mood: Mood) {
  if (voice.kind === "recorded") return `Recorded saying “${mood.text}”`
  const parts = (prompt: string | null) =>
    (prompt ?? "")
      .split(/[,.]/)
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean)
  const base = new Set(parts(baseOf(voice).prompt))
  return parts(mood.prompt)
    .filter((p) => !base.has(p))
    .join(" · ")
}

/**
 * Open an editor at its latest round or recording, as a chat would, and
 * again when `key` (its mood) changes. A frame late, so it lands after the
 * router's scroll reset for the new page.
 */
export function useOpenAtLatest(key: string) {
  React.useEffect(() => {
    const frame = requestAnimationFrame(() =>
      window.scrollTo({ top: document.body.scrollHeight })
    )
    return () => cancelAnimationFrame(frame)
  }, [key])
}
