import * as React from "react"
import { cn } from "cn"
import {
  CATEGORIES,
  changedIds,
  compose,
  segments,
  valueOf,
  type Builder,
} from "@/mock/builder"
import { builderOf, type Mood, type Voice } from "@/mock/data"
import { usePlayer } from "@/mock/player"

/**
 * What the voice page knows about a voice: the line it's speaking, how the
 * default voice is made, what each mood changes, and the prompt in large type.
 */

export const SAMPLE_TEXT =
  "Morning. You've got two meetings today, and the first one has moved to half ten."

/**
 * The line on the page, which mood is saying it, and the takes already
 * spoken. A mood that hasn't said the current line yet generates first.
 */
export function useLine(voice: Voice) {
  const player = usePlayer()
  const [text, setText] = React.useState(SAMPLE_TEXT)
  const [moodId, setMoodId] = React.useState(voice.moods[0].id)
  const [spoken, setSpoken] = React.useState<Set<string>>(() => new Set())
  const [busy, setBusy] = React.useState(false)
  const mood = voice.moods.find((m) => m.id === moodId) ?? voice.moods[0]
  // Mock: a spoken line reuses the mood's clip, keyed by the text so an edit is a new take.
  const srcFor = (m: Mood) => `${m.src}?line=${hash(text)}`
  const play = (m: Mood) => {
    const src = srcFor(m)
    if (spoken.has(src)) return player.toggle(src)
    setBusy(true)
    setTimeout(() => {
      setSpoken((s) => new Set(s).add(src))
      setBusy(false)
      player.toggle(src)
    }, 700)
  }
  return {
    voice,
    text,
    setText,
    mood,
    src: srcFor(mood),
    srcFor,
    /** Whether the current mood has already said the current line. */
    ready: spoken.has(srcFor(mood)),
    busy,
    play: () => play(mood),
    /** Load a mood into the player and play it. */
    playMood(m: Mood) {
      setMoodId(m.id)
      play(m)
    },
  }
}
export type Line = ReturnType<typeof useLine>

function hash(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

export const moodLabel = (m: Mood) => m.name

export type Piece = { id: string; label: string; value: string }

/**
 * How the default voice is made: the recordings it's cloned from, or its
 * prompt and the settings that built it (none for a hand-written prompt).
 */
export function recipe(voice: Voice) {
  const root = voice.moods[0]
  const source = voice.source
  if (source.kind === "recorded")
    return {
      kind: "recorded" as const,
      // One today; the list allows for more if the model can take them.
      recordings: [
        {
          file:
            voice.recordings.find((r) =>
              r.sentences.some((s) => s.id === root.takeId)
            )?.name ?? "",
          transcript: root.transcript,
        },
      ],
    }
  const builder = builderOf(voice, root)
  if (!builder)
    return {
      kind: "designed" as const,
      text: source.description,
      pieces: [] as Piece[],
    }
  const pieces = CATEGORIES.filter(
    (c) => builder[c.id].on && valueOf(c, builder)
  ).map((c) => {
    const flags = (c.flags ?? [])
      .filter((f) => builder[c.id].flags[f.id])
      .map((f) => f.label.toLowerCase())
    return {
      id: c.id,
      label: c.label,
      value:
        cap(valueOf(c, builder)) +
        (flags.length ? ` · ${flags.join(", ")}` : ""),
    }
  })
  return { kind: "designed" as const, text: compose(builder), pieces }
}

/** What a mood changes from the default in a few words, or what a recorded mood says. */
export function moodGist(voice: Voice, mood: Mood) {
  if (voice.source.kind === "recorded")
    return `Recorded saying “${mood.transcript}”`
  const base = builderOf(voice, voice.moods[0])
  const b = builderOf(voice, mood)
  if (!base || !b) return ""
  return [...changedIds(base, b)]
    .map((id) => {
      const c = CATEGORIES.find((x) => x.id === id)!
      return b[id].on ? valueOf(c, b) : `no ${valueOf(c, base)}`
    })
    .join(" · ")
}

/**
 * A prompt in large type. `own` marks what a mood changes from the root, and
 * `base` shows what the mood turned off.
 */
export function BigPrompt({
  builder,
  own = new Set(),
  base,
  className,
}: {
  builder: Builder
  own?: Set<string>
  base?: Builder
  className?: string
}) {
  const parts = segments(builder)
  const gone = base
    ? segments(base).filter(
        (s) => own.has(s.id) && !parts.some((p) => p.id === s.id)
      )
    : []
  return (
    <p
      className={cn(
        "text-2xl leading-snug font-medium tracking-tight text-balance sm:text-3xl",
        className
      )}
    >
      {parts.map((s, i) => {
        const text = i === 0 ? cap(s.text) : s.text
        return (
          <React.Fragment key={i}>
            {i > 0 && ", "}
            {own.has(s.id) ? (
              <mark className="rounded-sm bg-primary/20 px-1 text-foreground">
                {text}
              </mark>
            ) : (
              <span className={cn(own.size > 0 && "text-muted-foreground")}>
                {text}
              </span>
            )}
          </React.Fragment>
        )
      })}
      {gone.map((s) => (
        <React.Fragment key={s.id}>
          ,{" "}
          <span className="text-muted-foreground/70 line-through">
            {s.text}
          </span>
        </React.Fragment>
      ))}
      .
    </p>
  )
}

const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t)
