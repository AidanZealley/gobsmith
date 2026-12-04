import * as React from "react"
import {
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
} from "lucide-react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  audioSrc,
  baseOf,
  needsRecast,
  type Mood,
  type Round,
  type Take,
  type Voice,
} from "@/api/types"
import { api, useChange, type Changed } from "@/api/voices"
import { PlayButton, Waveform } from "@/components/player"
import { SimilarityBadge, UseButton } from "@/components/shared"
import { Composer, DEFAULT_TEMPERATURE, type Draft } from "./composer"
import { NamePrompt, namesFromPrompt, useNamePrompt } from "./name-prompt"
import { SAMPLE_TEXT, useOpenAtLatest } from "./voice-kit"
import { NewMoodDialog, VoiceMenu } from "./voice-menu"

/**
 * Making and editing a voice. Each mood has a history of rounds: a prompt
 * sent and the takes it made. Any take, however old, can become the mood's
 * clip, or be loaded back into the composer to work from. A new voice
 * doesn't exist on the server until its first send creates it.
 */
export function Forge({
  voice,
  mood: moodId,
  onMood,
  initial,
  onCreated,
  onGone,
}: {
  /** Undefined for a new voice. */
  voice: Voice | undefined
  /** The mood being worked on (the page's, so it's in the URL). */
  mood: string
  /** A new voice has only its base, so it never changes mood. */
  onMood?: (id: string) => void
  /** Where to start: the draft and name a new voice had on another page. */
  initial?: { draft?: Draft; name?: string }
  /** The first send made the voice, from this draft. */
  onCreated?: (id: string, draft: Draft) => void
  /** Its last take was removed before it was published, so it's gone. */
  onGone?: (draft: Draft, name: string) => void
}) {
  const change = useChange()
  const [newName, setNewName] = React.useState(initial?.name || UNTITLED)
  const shown = voice ?? newVoice(newName)
  const mood = shown.moods.find((m) => m.id === moodId) ?? baseOf(shown)
  const rounds = shown.rounds.filter((r) => r.mood === mood.id)
  const [naming, setNaming] = React.useState(false)
  const textarea = React.useRef<HTMLTextAreaElement>(null)
  const askName = useNamePrompt(voice)

  /** A mood starts from its clip's prompt, else its latest round's, else the base voice's. */
  const startFrom = (m: Mood) =>
    m.prompt ??
    shown.rounds.findLast((r) => r.mood === m.id)?.prompt ??
    baseOf(shown).prompt ??
    ""
  const [draft, setDraft] = React.useState<Draft>(
    () =>
      initial?.draft ?? {
        text: startFrom(mood),
        from: null,
        line: SAMPLE_TEXT,
        temperature: DEFAULT_TEMPERATURE,
      }
  )

  const toBottom = () =>
    requestAnimationFrame(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" })
    )
  useOpenAtLatest(mood.id)

  const switchMood = (m: Mood) => {
    onMood?.(m.id)
    setDraft((d) => ({ ...d, text: startFrom(m), from: null }))
  }

  const load = (round: Round, take: Take) => {
    setDraft((d) => ({
      ...d,
      text: round.prompt,
      from: take,
      temperature: round.temperature,
    }))
    textarea.current?.focus()
  }

  const send = () =>
    change.mutate(
      () =>
        api.addRound({
          voice: voice?.id,
          name: newName,
          mood: mood.id,
          prompt: draft.text.trim(),
          line: draft.line,
          seed: draft.from?.seed ?? null,
          temperature: draft.temperature,
        }),
      {
        onSuccess: (v) => {
          if (!voice) onCreated?.(v.id, draft)
          toBottom()
        },
      }
    )

  return (
    // Fills the window below the header, with the page's bottom padding
    // taken back, so the composer sits at the bottom even with no history.
    <div className="mx-auto -mb-6 flex min-h-[calc(100svh-5rem)] max-w-3xl flex-col md:-mb-10 md:min-h-[calc(100svh-6rem)]">
      <header className="mx-auto flex w-full max-w-2xl flex-row items-center gap-3">
        <VoiceName
          name={voice?.name ?? newName}
          autoFocus={!voice}
          onSave={(name) =>
            voice
              ? change.mutate(() => api.patchVoice(voice.id, { name }))
              : setNewName(name)
          }
        />
        {voice && <VoiceMenu voice={voice} />}
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-14 pt-10 pb-12">
        {rounds.length === 0 && (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyTitle>
                {mood.id === "base"
                  ? "Describe a voice"
                  : `${mood.name}: same person, new delivery`}
              </EmptyTitle>
              <EmptyDescription>
                {mood.id === "base"
                  ? "Pick traits or write your own description. Each send makes three takes."
                  : "Starts from the base voice's prompt. Change whatever this mood needs; the first take uses the base voice's seed."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {voice &&
          rounds.map((r) => (
            <React.Fragment key={r.id}>
              <RoundView
                voice={voice}
                mood={mood}
                round={r}
                seeding={draft.from?.id}
                onLoad={load}
                onGone={() => onGone?.(draft, shown.name)}
              />
              {askName && r.takes.some((t) => t.id === baseOf(voice).clip) && (
                <NamePrompt
                  voice={voice}
                  suggestions={namesFromPrompt(r.prompt)}
                />
              )}
            </React.Fragment>
          ))}
      </div>

      <div className="sticky bottom-0 z-10 -mx-2 bg-linear-to-t from-background via-background/90 to-transparent px-2 pt-6 pb-4">
        {needsRecast(shown, mood) && (
          <p className="mx-auto mb-3 flex w-full max-w-2xl flex-row gap-2.5 rounded-lg border bg-background px-3.5 py-2.5 text-sm shadow-xs">
            <RotateCcw className="size-4 shrink-0 translate-y-0.5 text-muted-foreground" />
            <span>
              <span className="font-medium">Needs recast.</span>{" "}
              <span className="text-muted-foreground">
                The base voice has changed since this mood was made. Generate
                new takes and use one that still sounds like {shown.name}.
              </span>
            </span>
          </p>
        )}
        <Composer
          voice={shown}
          moodId={mood.id}
          onMood={(id) => switchMood(shown.moods.find((m) => m.id === id)!)}
          onNewMood={() => setNaming(true)}
          draft={draft}
          onDraft={setDraft}
          onSend={send}
          sending={change.isPending}
          textarea={textarea}
        />
      </div>

      {voice && (
        <NewMoodDialog
          voice={voice}
          open={naming}
          onOpenChange={setNaming}
          onCreated={switchMood}
        />
      )}
    </div>
  )
}

/** What the editor shows before a new voice's first send creates it. */
export function newVoice(
  name: string,
  kind: Voice["kind"] = "designed"
): Voice {
  return {
    id: "",
    name,
    kind,
    lang: "en",
    favourite: false,
    sample_text: null,
    created: 0,
    moods: [
      {
        id: "base",
        name: "Base voice",
        clip: null,
        rootClip: null,
        created: 0,
        text: null,
        seconds: null,
        seed: null,
        prompt: null,
      },
    ],
    rounds: [],
    recordings: [],
  }
}

/**
 * The voice's name, edited in place. It saves when you leave the field or
 * press Enter, not on every keystroke; Escape puts it back.
 */
/** What a voice is called until it's named; the server's default too. */
export const UNTITLED = "Untitled voice"

/**
 * The voice's name, edited in place. With `autoFocus` (a new voice), it
 * starts focused with the name selected, so typing names it.
 */
export function VoiceName({
  name,
  autoFocus,
  onSave,
}: {
  name: string
  autoFocus?: boolean
  onSave: (name: string) => void
}) {
  const [value, setValue] = React.useState(name)
  // Follow the saved name when it changes (it's saved, or it loaded).
  const [saved, setSaved] = React.useState(name)
  if (saved !== name) {
    setSaved(name)
    setValue(name)
  }
  return (
    <input
      aria-label="Voice name"
      value={value}
      placeholder={UNTITLED}
      autoFocus={autoFocus}
      onFocus={(e) => autoFocus && e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        const next = value.trim()
        if (next && next !== name) onSave(next)
        else setValue(name)
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur()
        if (e.key === "Escape") {
          const field = e.currentTarget
          setValue(name)
          requestAnimationFrame(() => field.blur())
        }
      }}
      className="min-w-0 flex-1 bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-foreground"
    />
  )
}

/** One round: its version, the prompt, and its takes. */
function RoundView({
  voice,
  mood,
  round,
  seeding,
  onLoad,
  onGone,
}: {
  voice: Voice
  mood: Mood
  round: Round
  /** The take the composer's seed came from. */
  seeding?: string
  onLoad: (round: Round, take: Take) => void
  onGone: () => void
}) {
  const change = useChange()
  const remove = useChange<Changed>()
  const removeTake = (t: Take) =>
    remove.mutate(() => api.removeTake(t.id), {
      onSuccess: (c) => "deleted" in c && onGone(),
    })
  const pending = round.takes.some((t) => t.status === "pending")
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-row items-start gap-3">
        <Badge variant="outline" className="mt-0.5 bg-background tabular-nums">
          V{round.n}
        </Badge>
        <p className="min-w-0 flex-1 text-lg leading-snug text-pretty">
          {round.prompt}
        </p>
        {round.temperature !== DEFAULT_TEMPERATURE && (
          <Badge variant="secondary" className="mt-0.5 tabular-nums">
            Temp {round.temperature}
          </Badge>
        )}
        {round.seed !== null && (
          <Badge variant="secondary" className="mt-0.5 tabular-nums">
            Seed {round.seed}
          </Badge>
        )}
      </div>

      <Card className="gap-0 divide-y bg-background py-0">
        {round.takes.map((t) =>
          t.status === "ready" ? (
            <TakeRow
              key={t.id}
              take={t}
              mood={mood.name}
              active={mood.clip === t.id}
              seeding={seeding === t.id}
              onUse={() =>
                change.mutate(() =>
                  api.patchMood(voice.id, mood.id, { clip: t.id })
                )
              }
              onLoad={() => onLoad(round, t)}
              onRemove={() => removeTake(t)}
              removing={remove.isPending}
            />
          ) : (
            <div
              key={t.id}
              className="flex h-14 flex-row items-center gap-3 px-4 text-sm text-muted-foreground"
            >
              {t.status === "pending" ? (
                <>
                  <Spinner />
                  <span className="shimmer">Generating take</span>
                </>
              ) : (
                <>
                  <TriangleAlert className="size-4" />
                  <span className="flex-1">This take didn't finish.</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => change.mutate(() => api.retryTake(t.id))}
                  >
                    Retry
                  </Button>
                  <RemoveTake
                    onRemove={() => removeTake(t)}
                    disabled={remove.isPending}
                  />
                </>
              )}
            </div>
          )
        )}
      </Card>

      <Button
        variant="outline"
        size="sm"
        className="self-center bg-background"
        disabled={pending}
        onClick={() => change.mutate(() => api.moreTakes(round.id))}
      >
        Generate more
      </Button>
    </section>
  )
}

function TakeRow({
  take,
  mood,
  active,
  seeding,
  onUse,
  onLoad,
  onRemove,
  removing,
}: {
  take: Take
  /** The mood's name, for the Use tooltip. */
  mood: string
  active: boolean
  /** The composer is working from this take's seed. */
  seeding: boolean
  onUse: () => void
  onLoad: () => void
  onRemove: () => void
  removing: boolean
}) {
  const src = audioSrc(take.id)
  return (
    <div
      className={cn(
        "flex h-14 flex-row items-center gap-3 px-4 first:rounded-t-xl last:rounded-b-xl",
        active && "bg-muted/60",
        seeding && "ring-1 ring-foreground/25 ring-inset"
      )}
    >
      <PlayButton src={src} />
      <Waveform src={src} bars={72} className="h-8 min-w-0 flex-1" />
      {take.similarity !== null && (
        <span className="max-sm:hidden">
          <SimilarityBadge value={take.similarity} />
        </span>
      )}
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              size="icon-sm"
              variant={seeding ? "secondary" : "ghost"}
              aria-pressed={seeding}
              aria-label="Work from this take"
              onClick={onLoad}
            />
          }
        >
          <SlidersHorizontal />
        </TooltipTrigger>
        <TooltipContent>
          {seeding
            ? "The composer is using this take's seed"
            : "Load its prompt and seed into the composer"}
        </TooltipContent>
      </Tooltip>
      <RemoveTake
        onRemove={onRemove}
        disabled={active || removing}
        inUse={active}
      />
      <UseButton active={active} mood={mood} onUse={onUse} />
    </div>
  )
}

function RemoveTake({
  onRemove,
  disabled,
  inUse = false,
}: {
  onRemove: () => void
  disabled: boolean
  inUse?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-muted-foreground"
            aria-label="Remove this take"
            disabled={disabled}
            onClick={onRemove}
          />
        }
      >
        <Trash2 />
      </TooltipTrigger>
      <TooltipContent>
        {inUse
          ? "This mood uses it. Use another take first."
          : "Remove this take"}
      </TooltipContent>
    </Tooltip>
  )
}
