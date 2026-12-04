import * as React from "react"
import { baseOf, speechId, type Mood, type Voice } from "@/api/types"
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
export function useLine(voice: Voice) {
  const player = usePlayer()
  const [text, setText] = React.useState(SAMPLE_TEXT)
  const [moodId, setMoodId] = React.useState("base")
  // Spoken lines by mood clip and text, so a new clip or an edit is a new line.
  const [spoken, setSpoken] = React.useState<Map<string, Spoken>>(
    () => new Map()
  )
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const moods = voice.moods.filter((m) => m.clip)
  const mood = moods.find((m) => m.id === moodId) ?? baseOf(voice)
  const key = (m: Mood) => `${m.id}\n${m.clip}\n${text.trim()}`

  const play = async (m: Mood) => {
    const done = spoken.get(key(m))
    if (done) return player.toggle(done.src)
    setBusy(true)
    setError(null)
    try {
      const line = await speak(speechId(voice, m), text)
      setSpoken((s) => new Map(s).set(key(m), line))
      player.toggle(line.src)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const current = spoken.get(key(mood))
  return {
    voice,
    moods,
    text,
    setText,
    mood,
    /** The current mood's spoken line, or "" until it's spoken. */
    src: current?.src ?? "",
    seconds: current?.seconds ?? null,
    srcFor: (m: Mood) => spoken.get(key(m))?.src ?? "",
    busy,
    error,
    play: () => void play(mood),
    /** Load a mood into the player and play it. */
    playMood(m: Mood) {
      setMoodId(m.id)
      void play(m)
    },
  }
}
export type Line = ReturnType<typeof useLine>

/**
 * Speak a line as wav. The server streams it with an unknown length in its
 * header; once it's all here, the real lengths go in, so the browser can
 * show its duration and seek.
 */
async function speak(voice: string, input: string): Promise<Spoken> {
  const res = await fetch("/api/speech", {
    method: "POST",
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
export function moodGist(voice: Voice, mood: Mood) {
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
