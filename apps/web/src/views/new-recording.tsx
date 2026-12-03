import * as React from "react"
import { ArrowLeft, AudioLines, Mic, Trash2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { useStudio } from "@/mock/studio"
import { RecordBar, Script, clock } from "./recorder"

/**
 * Starting a recorded voice: collect recordings of one person (upload, or
 * read a script into the mic), then choose clips in the recorded editor.
 * The recordings belong to a draft voice, so nothing is lost moving on.
 */
export function NewRecording({
  voiceId,
  back,
  onContinue,
}: {
  voiceId: string
  back: () => void
  onContinue: () => void
}) {
  const studio = useStudio()
  const voice = studio.voice(voiceId)!
  const recordings = voice.recordings.filter((r) => r.moodId === "base")
  const [recording, setRecording] = React.useState(false)

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-row items-center gap-3">
        <Button variant="ghost" size="icon-sm" aria-label="Back" onClick={back}>
          <ArrowLeft />
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">
          New recorded voice
        </h1>
      </header>

      <div className="grid gap-3 rounded-2xl bg-muted/50 p-3 md:grid-cols-2">
        <div className="flex h-[32rem] flex-col rounded-xl border border-dashed bg-background/60 p-3">
          {recording ? (
            <>
              <p className="px-3 pt-3 text-sm font-medium">
                Read this aloud, in your normal voice
              </p>
              <Script moodId="base" className="min-h-0 flex-1 px-3 py-4" />
              <RecordBar
                onStop={() => {
                  studio.record(
                    voiceId,
                    "base",
                    "mic",
                    `Recording ${recordings.length + 1}`
                  )
                  setRecording(false)
                }}
              />
            </>
          ) : (
            <>
              <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-6 text-center">
                <p className="font-medium">Upload audio or record it here</p>
                <p className="text-sm text-muted-foreground">
                  One person, clear speech, any length. Gobsmith finds the best
                  5–15 second sentences to use.
                </p>
              </div>
              <div className="grid grid-cols-2 rounded-lg border bg-background p-1 shadow-xs">
                <Button
                  variant="ghost"
                  onClick={() =>
                    studio.record(voiceId, "base", "upload", "interview.m4a")
                  }
                >
                  <Upload /> Upload files
                </Button>
                <Button variant="ghost" onClick={() => setRecording(true)}>
                  <Mic /> Record audio
                </Button>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col gap-4 rounded-xl border bg-background p-5">
          <h2 className="font-medium">Recordings</h2>
          {recordings.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nothing yet. A minute of reading gives plenty to choose from.
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {recordings.map((r) => (
              <li key={r.id} className="flex flex-row items-center gap-3">
                <span className="grid size-10 place-items-center rounded-lg bg-muted">
                  {r.pending ? <Spinner /> : <AudioLines className="size-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {r.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {r.pending
                      ? "Transcribing…"
                      : `${clock(r.seconds)} · ${r.sentences.filter((s) => s.clip).length} usable sentences`}
                  </span>
                </span>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Remove"
                  onClick={() => studio.removeRecording(voiceId, r.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-row items-center justify-between gap-3 border-t pt-4">
            <div className="flex flex-row items-center gap-2">
              <Switch id="denoise" defaultChecked />
              <Label htmlFor="denoise" className="font-normal">
                Remove background noise
              </Label>
            </div>
            <Button
              disabled={!recordings.some((r) => !r.pending)}
              onClick={onContinue}
            >
              Choose clips
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
