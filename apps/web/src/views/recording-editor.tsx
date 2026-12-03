import * as React from "react"
import { Mic, ScrollText, Upload } from "lucide-react"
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
import type { Recording, Voice } from "@/mock/data"
import { PlayButton } from "@/mock/player"
import { SimilarityBadge, UseButton } from "@/mock/shared"
import { useStudio } from "@/mock/studio"
import { MoodPicker } from "./composer"
import { NewMoodDialog } from "./forge"
import { RecordBar, Script, clock, sourceLabel } from "./recorder"

/**
 * Editing a recorded voice. Each mood has a history of recordings, cut into
 * sentences; any usable sentence, from any recording, can become the mood's
 * clip. There's no prompt: a new recording is the only way to change it.
 */
export function RecordingEditor({
  voiceId,
  mood: initialMood = "base",
  addingMood = false,
}: {
  voiceId: string
  mood?: string
  addingMood?: boolean
}) {
  const studio = useStudio()
  const voice = studio.voice(voiceId)!
  const [moodId, setMoodId] = React.useState(initialMood)
  const [naming, setNaming] = React.useState(addingMood)
  const [recording, setRecording] = React.useState(false)
  const recordings = voice.recordings.filter((r) => r.moodId === moodId)

  // Open on the latest recording, as a chat would.
  React.useEffect(() => {
    window.scrollTo({ top: document.body.scrollHeight })
  }, [moodId])
  const add = (source: Recording["source"], name: string) => {
    studio.record(voice.id, moodId, source, name)
    requestAnimationFrame(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" })
    )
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
        {recordings.length === 0 && (
          <p className="px-6 py-16 text-center text-muted-foreground">
            Record or upload {voice.name || "this voice"} speaking the way this
            mood sounds.
          </p>
        )}
        {recordings.map((r) => (
          <RecordingView
            key={r.id}
            voice={voice}
            moodId={moodId}
            recording={r}
          />
        ))}
      </div>

      <div className="sticky bottom-0 z-10 -mx-2 bg-linear-to-t from-background via-background/90 to-transparent px-2 pt-6 pb-4">
        <div className="flex flex-col rounded-[calc(var(--radius-md)+0.5rem)] border bg-background shadow-lg">
          {recording && (
            <div className="flex flex-col gap-3 border-b p-2">
              <Script moodId={moodId} className="max-h-40 px-2 pt-2" />
              <RecordBar
                className="shadow-none"
                onStop={() => {
                  add("mic", "Recorded 3 Dec")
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
                setMoodId(id)
                setRecording(false)
              }}
              onNewMood={() => setNaming(true)}
            />
            <Popover>
              <PopoverTrigger
                render={
                  <Button variant="ghost" size="sm" className="ml-auto" />
                }
              >
                <ScrollText /> Script
              </PopoverTrigger>
              <PopoverContent side="top" align="end" className="w-96">
                <Script moodId={moodId} className="max-h-64 text-sm" />
              </PopoverContent>
            </Popover>
            <Button
              variant="outline"
              size="sm"
              onClick={() => add("upload", "clip.wav")}
            >
              <Upload /> Upload
            </Button>
            <Button
              size="sm"
              variant={recording ? "secondary" : "default"}
              onClick={() => setRecording(!recording)}
            >
              <Mic /> {recording ? "Cancel" : "Record"}
            </Button>
          </div>
        </div>
      </div>

      <NewMoodDialog
        open={naming}
        onOpenChange={setNaming}
        onCreate={(name) => {
          setMoodId(studio.newMood(voice.id, name))
          setNaming(false)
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
}: {
  voice: Voice
  moodId: string
  recording: Recording
}) {
  const studio = useStudio()
  const mood = voice.moods.find((m) => m.id === moodId)!
  const clips = r.sentences.filter((s) => s.clip)
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-row items-center gap-3">
        <Badge variant="outline" className="bg-background tabular-nums">
          R{r.n}
        </Badge>
        <span className="font-medium">{r.name}</span>
        <span className="text-sm text-muted-foreground">{sourceLabel(r)}</span>
      </div>
      <Card className="gap-0 divide-y bg-background py-0">
        {r.pending ? (
          <div className="flex h-14 flex-row items-center gap-3 px-4 text-sm text-muted-foreground">
            <Spinner />
            <span className="shimmer">Transcribing and finding clips</span>
          </div>
        ) : clips.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted-foreground">
            No usable sentences: none was 5–15 seconds of one clear speaker.
          </p>
        ) : (
          clips.map((s) => {
            const active = mood.takeId === s.id
            return (
              <div
                key={s.id}
                className={cn(
                  "flex flex-row items-center gap-3 px-4 py-3 first:rounded-t-xl last:rounded-b-xl",
                  active && "bg-muted/60"
                )}
              >
                <PlayButton src={s.clip!.src} />
                <span className="w-10 shrink-0 text-xs text-muted-foreground tabular-nums">
                  {clock(s.start)}
                </span>
                <p className="line-clamp-2 min-w-0 flex-1 text-sm">{s.text}</p>
                {!(moodId === "base" && active) && (
                  <span className="max-sm:hidden">
                    <SimilarityBadge value={s.clip!.similarity} />
                  </span>
                )}
                <UseButton
                  active={active}
                  mood={mood.name}
                  onUse={() => studio.useSentence(voice.id, moodId, s)}
                />
              </div>
            )
          })
        )}
      </Card>
    </section>
  )
}
