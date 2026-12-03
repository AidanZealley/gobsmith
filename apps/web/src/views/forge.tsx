import * as React from "react"
import { FileAudio, RotateCcw, SlidersHorizontal } from "lucide-react"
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
  needsRecast,
  type Mood,
  type Round,
  type Take,
  type Voice,
} from "@/mock/data"
import { PlayButton, Waveform } from "@/mock/player"
import { SimilarityBadge, UseButton } from "@/mock/shared"
import { useStudio } from "@/mock/studio"
import { Composer, type Draft } from "./composer"
import { SAMPLE_TEXT } from "./voice-kit"

/**
 * Making and editing a voice. Each mood has a history of rounds: a prompt
 * sent and the takes it made. Any take, however old, can become the mood's
 * active take, or be loaded back into the composer to work from.
 */
export function Forge({
  voiceId,
  record,
  mood: initialMood = "base",
  addingMood = false,
}: {
  voiceId: string
  record: () => void
  /** The mood to open on. */
  mood?: string
  /** Open straight on naming a new mood, as the voice page's Add mood does. */
  addingMood?: boolean
}) {
  const studio = useStudio()
  const voice = studio.voice(voiceId)!
  const [moodId, setMoodId] = React.useState(initialMood)
  const mood = voice.moods.find((m) => m.id === moodId)!
  const rounds = voice.rounds.filter((r) => r.moodId === moodId)
  const [naming, setNaming] = React.useState(addingMood)
  const textarea = React.useRef<HTMLTextAreaElement>(null)

  /** A mood starts from its own prompt; a new mood from the base voice's. */
  const startFrom = (m: Mood) => m.prompt ?? voice.moods[0].prompt ?? ""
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

  const switchMood = (id: string) => {
    setMoodId(id)
    setDraft((d) => ({
      ...d,
      text: startFrom(voice.moods.find((m) => m.id === id) ?? mood),
      from: null,
    }))
  }

  const load = (round: Round, take: Take) => {
    setDraft((d) => ({ ...d, text: round.prompt, from: take }))
    textarea.current?.focus()
  }

  const send = () => {
    studio.send(voice.id, moodId, {
      prompt: draft.text.trim(),
      line: draft.line,
      seed: draft.from?.seed ?? null,
    })
    toBottom()
  }

  return (
    // Fills the window below the header, with the page's bottom padding
    // taken back, so the composer sits at the bottom even with no history.
    <div className="mx-auto -mb-6 flex min-h-[calc(100svh-5rem)] max-w-3xl flex-col md:-mb-10 md:min-h-[calc(100svh-6rem)]">
      <header className="mx-auto flex w-full max-w-2xl flex-row items-center gap-3">
        <input
          aria-label="Voice name"
          value={voice.name}
          placeholder="New voice"
          onChange={(e) => studio.rename(voice.id, e.target.value)}
          className="min-w-0 flex-1 bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-foreground"
        />
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-14 pt-10 pb-12">
        {rounds.length === 0 && (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyTitle>
                {moodId === "base"
                  ? "Describe a voice"
                  : `${mood.name}: same person, new delivery`}
              </EmptyTitle>
              <EmptyDescription>
                {moodId === "base"
                  ? "Pick traits or write your own description. Each send makes three takes."
                  : "Starts from the base voice's prompt. Change whatever this mood needs; the first take uses the base voice's seed."}
              </EmptyDescription>
            </EmptyHeader>
            {moodId === "base" && !voice.moods[0].takeId && (
              <EmptyContent>
                <Button variant="ghost" size="sm" onClick={record}>
                  <FileAudio /> Clone a recording instead
                </Button>
              </EmptyContent>
            )}
          </Empty>
        )}
        {rounds.map((r) => (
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
        {needsRecast(voice, mood) && (
          <p className="mx-auto mb-3 flex w-full max-w-2xl flex-row gap-2.5 rounded-lg border bg-background px-3.5 py-2.5 text-sm shadow-xs">
            <RotateCcw className="size-4 shrink-0 translate-y-0.5 text-muted-foreground" />
            <span>
              <span className="font-medium">Needs recast.</span>{" "}
              <span className="text-muted-foreground">
                The base voice has changed since this mood was made. Generate
                new takes and use one that still sounds like {voice.name}.
              </span>
            </span>
          </p>
        )}
        <Composer
          voice={voice}
          moodId={moodId}
          onMood={switchMood}
          onNewMood={() => setNaming(true)}
          draft={draft}
          onDraft={setDraft}
          onSend={send}
          textarea={textarea}
        />
      </div>

      <NewMoodDialog
        open={naming}
        onOpenChange={setNaming}
        onCreate={(name) => {
          switchMood(studio.newMood(voice.id, name))
          setNaming(false)
        }}
      />
    </div>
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
  const studio = useStudio()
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
        {round.takes.map((t) => (
          <TakeRow
            key={t.id}
            take={t}
            mood={mood.name}
            active={mood.takeId === t.id}
            seeding={seeding === t.id}
            similarity={
              mood.id === "base" ? undefined : studio.similarity(voice, t)
            }
            onUse={() => studio.setActive(voice.id, mood.id, t)}
            onLoad={() => onLoad(round, t)}
          />
        ))}
        {Array.from({ length: round.pending }, (_, i) => (
          <div
            key={i}
            className="flex h-14 flex-row items-center gap-3 px-4 text-sm text-muted-foreground"
          >
            <Spinner />
            <span className="shimmer">Generating take</span>
          </div>
        ))}
      </Card>

      <Button
        variant="outline"
        size="sm"
        className="self-center bg-background"
        disabled={round.pending > 0}
        onClick={() => studio.moreTakes(voice.id, round.id)}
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
  similarity,
  onUse,
  onLoad,
}: {
  take: Take
  /** The mood's name, for the Use tooltip. */
  mood: string
  active: boolean
  /** The composer is working from this take's seed. */
  seeding: boolean
  similarity?: number
  onUse: () => void
  onLoad: () => void
}) {
  return (
    <div
      className={cn(
        "flex h-14 flex-row items-center gap-3 px-4 first:rounded-t-xl last:rounded-b-xl",
        active && "bg-muted/60",
        seeding && "ring-1 ring-foreground/25 ring-inset"
      )}
    >
      <PlayButton src={take.src} />
      <Waveform src={take.src} bars={72} className="h-8 min-w-0 flex-1" />
      {similarity !== undefined && (
        <span className="max-sm:hidden">
          <SimilarityBadge value={similarity} />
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
