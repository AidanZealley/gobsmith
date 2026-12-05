import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  Check,
  Mic,
  Plus,
  ScrollText,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Spinner } from "@/components/ui/spinner"
import {
  audioSrc,
  baseOf,
  referenceClipsOf,
  type Recording,
  type Voice,
} from "@/api/types"
import { api, useChange, type Changed } from "@/api/voices"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { PlayButton } from "@/components/player"
import { SimilarityBadge } from "@/components/shared"
import { MoodPicker } from "./composer"
import { VoiceName } from "./forge"
import { useOpenAtLatest } from "./voice-kit"
import { NewMoodDialog, VoiceMenu } from "./voice-menu"
import {
  RecordBar,
  Script,
  canRecord,
  clock,
  sourceLabel,
  useFilePicker,
} from "./recorder"
import { NamePrompt, namesFromRecording, useNamePrompt } from "./name-prompt"

/**
 * Editing a recorded voice. Each mood has a history of recordings, cut into
 * sentences; any usable sentence, from any recording, can become the mood's
 * clip. There's no prompt: a new recording is the only way to change it.
 */
export function RecordingEditor({
  voice,
  mood,
  onMood,
}: {
  voice: Voice
  /** The mood being worked on (the page's, so it's in the URL). */
  mood: string
  onMood: (id: string) => void
}) {
  const change = useChange()
  const moodId = voice.moods.some((m) => m.id === mood) ? mood : "base"
  const selection = useChange()
  const [naming, setNaming] = React.useState(false)
  const [recording, setRecording] = React.useState(false)
  const askName = useNamePrompt(voice)
  const recordings = voice.recordings.filter((r) => r.mood === moodId)

  useOpenAtLatest(moodId)
  const add = (source: Recording["source"], file: Blob, filename: string) =>
    change.mutate(
      () =>
        api.addRecording({
          voice: voice.id,
          mood: moodId,
          source,
          file,
          filename,
        }),
      {
        onSuccess: () =>
          requestAnimationFrame(() =>
            window.scrollTo({
              top: document.body.scrollHeight,
              behavior: "smooth",
            })
          ),
      }
    )
  const files = useFilePicker((list) =>
    list.forEach((f) => add("upload", f, f.name))
  )

  return (
    // Fills the window below the header, with the page's bottom padding
    // taken back, so the composer sits at the bottom even with no history.
    <div className="mx-auto -mb-6 flex min-h-[calc(100svh-5rem)] max-w-3xl flex-col md:-mb-10 md:min-h-[calc(100svh-6rem)]">
      <header className="mx-auto flex w-full max-w-2xl flex-row items-center gap-3">
        <VoiceName
          name={voice.name}
          onSave={(name) =>
            change.mutate(() => api.patchVoice(voice.id, { name }))
          }
        />
        <VoiceMenu voice={voice} />
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-14 pt-10 pb-12">
        {recordings.length === 0 && (
          <p className="px-6 py-16 text-center text-muted-foreground">
            Record or upload {voice.name || "this voice"} speaking the way this
            mood sounds.
          </p>
        )}
        {recordings.map((r) => (
          <React.Fragment key={r.id}>
            <RecordingView
              voice={voice}
              moodId={moodId}
              recording={r}
              selecting={selection.isPending}
              onSelect={(clip, selected) =>
                selection.mutate(() =>
                  api.selectReferenceClip(voice.id, moodId, clip, selected)
                )
              }
            />
            {askName &&
              r.sentences.some((s) =>
                referenceClipsOf(baseOf(voice)).includes(s.id)
              ) && (
                <NamePrompt
                  voice={voice}
                  suggestions={namesFromRecording(r.name)}
                />
              )}
          </React.Fragment>
        ))}
      </div>

      <div className="sticky bottom-0 z-10 -mx-2 bg-linear-to-t from-background via-background/90 to-transparent px-2 pt-6 pb-4">
        <div className="flex flex-col rounded-[calc(var(--radius-md)+0.5rem)] border bg-background shadow-lg">
          {recording && (
            <div className="flex flex-col gap-3 border-b p-2">
              <Script moodId={moodId} className="max-h-40 px-2 pt-2" />
              <RecordBar
                className="shadow-none"
                onStop={(wav) => {
                  add("mic", wav, "recording.wav")
                  setRecording(false)
                }}
              />
            </div>
          )}
          <div className="flex flex-row items-center gap-2 p-2">
            <MoodPicker
              voice={voice}
              moodId={moodId}
              onMood={(id) => {
                onMood(id)
                setRecording(false)
              }}
              onNewMood={() => setNaming(true)}
            />
            <Popover>
              <PopoverTrigger render={<Button variant="ghost" size="sm" />}>
                <ScrollText /> Script
              </PopoverTrigger>
              <PopoverContent side="top" align="start" className="w-96">
                <Script moodId={moodId} className="max-h-64 text-sm" />
              </PopoverContent>
            </Popover>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={files.open}
            >
              <Upload /> Upload
            </Button>
            {files.input}
            {canRecord() && (
              <Button
                size="sm"
                variant={recording ? "secondary" : "default"}
                onClick={() => setRecording(!recording)}
              >
                <Mic /> {recording ? "Cancel" : "Record"}
              </Button>
            )}
          </div>
        </div>
      </div>

      <NewMoodDialog
        voice={voice}
        open={naming}
        onOpenChange={setNaming}
        onCreated={(m) => {
          onMood(m.id)
          setRecording(false)
        }}
      />
    </div>
  )
}

/** A recording: where it came from, then its usable sentences as takes. */
function RecordingView({
  voice,
  moodId,
  recording: r,
  selecting,
  onSelect,
}: {
  voice: Voice
  moodId: string
  recording: Recording
  selecting: boolean
  onSelect: (id: string, selected: boolean) => void
}) {
  const change = useChange()
  const remove = useChange<Changed>()
  const navigate = useNavigate()
  const mood = voice.moods.find((m) => m.id === moodId)!
  const clips = r.sentences.filter((s) => s.usable)
  // A sentence of it is a mood's clip: the server won't remove it.
  const inUse = voice.moods.some((m) =>
    r.sentences.some((s) => referenceClipsOf(m).includes(s.id))
  )
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-row items-center gap-3">
        <Badge variant="outline" className="bg-background tabular-nums">
          R{r.n}
        </Badge>
        <span className="font-medium">{r.name}</span>
        <span className="text-sm text-muted-foreground">{sourceLabel(r)}</span>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                size="icon-sm"
                variant="ghost"
                className="ml-auto text-muted-foreground"
                aria-label={`Remove ${r.name}`}
                disabled={inUse || remove.isPending}
                onClick={() =>
                  remove.mutate(() => api.removeRecording(r.id), {
                    // It was an unpublished voice's last recording.
                    onSuccess: (c) =>
                      "deleted" in c && navigate({ to: "/", replace: true }),
                  })
                }
              />
            }
          >
            <Trash2 />
          </TooltipTrigger>
          <TooltipContent>
            {inUse
              ? "A mood uses a sentence from it. Choose another clip first."
              : "Remove this recording and its sentences"}
          </TooltipContent>
        </Tooltip>
      </div>
      <Card className="gap-0 divide-y bg-background py-0">
        {r.status === "pending" ? (
          <div className="flex h-14 flex-row items-center gap-3 px-4 text-sm text-muted-foreground">
            <Spinner />
            <span className="shimmer">Transcribing and finding clips</span>
          </div>
        ) : r.status === "failed" ? (
          <div className="flex h-14 flex-row items-center gap-3 px-4 text-sm text-muted-foreground">
            <TriangleAlert className="size-4" />
            <span className="flex-1">This recording didn't finish.</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => change.mutate(() => api.retryRecording(r.id))}
            >
              Retry
            </Button>
          </div>
        ) : clips.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted-foreground">
            No speech detected in this recording.
          </p>
        ) : (
          clips.map((s) => {
            const active = referenceClipsOf(mood).includes(s.id)
            const blocked = !active && mood.referenceFull
            const SelectIcon = active ? Check : Plus
            const button = (
              <Button
                size="sm"
                variant={active ? "secondary" : "outline"}
                aria-pressed={active}
                className={blocked ? "pointer-events-none" : undefined}
                disabled={blocked || selecting}
                onClick={() => onSelect(s.id, !active)}
              >
                <SelectIcon /> {active ? "Selected" : "Use"}
              </Button>
            )
            return (
              <div
                key={s.id}
                className={cn(
                  "flex flex-row items-center gap-3 px-4 py-3 first:rounded-t-xl last:rounded-b-xl",
                  active && "bg-muted/60"
                )}
              >
                <PlayButton src={audioSrc(s.id)} />
                <span className="w-10 shrink-0 text-xs text-muted-foreground tabular-nums">
                  {clock(s.start)}
                </span>
                <p className="line-clamp-2 min-w-0 flex-1 text-sm">{s.text}</p>
                {s.similarity !== null && s.id !== baseOf(voice).clip && (
                  <span className="max-sm:hidden">
                    <SimilarityBadge value={s.similarity} />
                  </span>
                )}
                {blocked ? (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <span className="inline-flex rounded-md" tabIndex={0} />
                      }
                    >
                      {button}
                    </TooltipTrigger>
                    <TooltipContent>
                      You have at least 15 seconds selected. Remove a clip to
                      add another.
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  button
                )}
              </div>
            )
          })
        )}
      </Card>
    </section>
  )
}
