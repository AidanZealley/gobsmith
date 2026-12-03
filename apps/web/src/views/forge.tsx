import * as React from "react"
import {
  FileAudio,
  RotateCcw,
  SlidersHorizontal,
  TriangleAlert,
} from "lucide-react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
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
import { api, useChange } from "@/api/voices"
import { PlayButton, Waveform } from "@/components/player"
import { SimilarityBadge, UseButton } from "@/components/shared"
import { Composer, type Draft } from "./composer"
import { SAMPLE_TEXT } from "./voice-kit"

/**
 * Making and editing a voice. Each mood has a history of rounds: a prompt
 * sent and the takes it made. Any take, however old, can become the mood's
 * clip, or be loaded back into the composer to work from. A new voice
 * doesn't exist on the server until its first send creates it.
 */
export function Forge({
  voice,
  onCreated,
  record,
  mood: initialMood = "base",
  addingMood = false,
}: {
  /** Undefined for a new voice. */
  voice: Voice | undefined
  /** The first send made the voice. */
  onCreated: (id: string) => void
  record: () => void
  /** The mood to open on. */
  mood?: string
  /** Open straight on naming a new mood, as the voice page's Add mood does. */
  addingMood?: boolean
}) {
  const change = useChange()
  const [newName, setNewName] = React.useState("")
  const shown = voice ?? newVoice(newName)
  const [moodId, setMoodId] = React.useState(initialMood)
  const mood = shown.moods.find((m) => m.id === moodId) ?? baseOf(shown)
  const rounds = shown.rounds.filter((r) => r.mood === mood.id)
  const [naming, setNaming] = React.useState(addingMood)
  const textarea = React.useRef<HTMLTextAreaElement>(null)

  /** A mood starts from its clip's prompt, else its latest round's, else the base voice's. */
  const startFrom = (m: Mood) =>
    m.prompt ??
    shown.rounds.findLast((r) => r.mood === m.id)?.prompt ??
    baseOf(shown).prompt ??
    ""
  const [draft, setDraft] = React.useState<Draft>({
    text: startFrom(mood),
    from: null,
    line: SAMPLE_TEXT,
  })

  const toBottom = () =>
    requestAnimationFrame(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" })
    )
  // Open on the latest round, as a chat would.
  React.useEffect(() => {
    window.scrollTo({ top: document.body.scrollHeight })
  }, [moodId])

  const switchMood = (m: Mood) => {
    setMoodId(m.id)
    setDraft((d) => ({ ...d, text: startFrom(m), from: null }))
  }

  const load = (round: Round, take: Take) => {
    setDraft((d) => ({ ...d, text: round.prompt, from: take }))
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
        }),
      {
        onSuccess: (v) => {
          if (!voice) onCreated(v.id)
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
          onSave={(name) =>
            voice
              ? change.mutate(() => api.patchVoice(voice.id, { name }))
              : setNewName(name)
          }
        />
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
            {!voice && (
              <EmptyContent>
                <Button variant="ghost" size="sm" onClick={record}>
                  <FileAudio /> Clone a recording instead
                </Button>
              </EmptyContent>
            )}
          </Empty>
        )}
        {voice &&
          rounds.map((r) => (
            <RoundView
              key={r.id}
              voice={voice}
              mood={mood}
              round={r}
              seeding={draft.from?.id}
              onLoad={load}
            />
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
          open={naming}
          onOpenChange={setNaming}
          onCreate={(name) =>
            change.mutate(() => api.addMood(voice.id, name), {
              onSuccess: (v) => {
                switchMood(v.moods.at(-1)!)
                setNaming(false)
              },
            })
          }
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
export function VoiceName({
  name,
  onSave,
}: {
  name: string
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
      placeholder="New voice"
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
}: {
  voice: Voice
  mood: Mood
  round: Round
  /** The take the composer's seed came from. */
  seeding?: string
  onLoad: (round: Round, take: Take) => void
}) {
  const change = useChange()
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
}: {
  take: Take
  /** The mood's name, for the Use tooltip. */
  mood: string
  active: boolean
  /** The composer is working from this take's seed. */
  seeding: boolean
  onUse: () => void
  onLoad: () => void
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
      <UseButton active={active} mood={mood} onUse={onUse} />
    </div>
  )
}

export function NewMoodDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (name: string) => void
}) {
  const [name, setName] = React.useState("")
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (o) setName("")
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!name.trim()) return
            onCreate(name.trim())
            setName("")
          }}
        >
          <DialogHeader>
            <DialogTitle>New mood</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            aria-label="Mood name"
            placeholder="Worried"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <DialogFooter>
            <Button type="submit" disabled={!name.trim()}>
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
