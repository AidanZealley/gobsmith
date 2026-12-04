import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { AudioLines, Mic, Trash2, TriangleAlert, Upload } from "lucide-react"
import type { Voice } from "@/api/types"
import { api, useChange, type Changed } from "@/api/voices"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { VoiceName } from "./forge"
import { RecordBar, Script, canRecord, clock, useFilePicker } from "./recorder"

/**
 * Starting a recorded voice: collect recordings of one person (upload, or
 * read a script into the mic), then choose clips in the recorded editor. The
 * first recording creates the voice on the server; the rest join it.
 */
export function NewRecording({
  voice,
  onCreated,
  onGone,
}: {
  /** Undefined until the first recording creates it. */
  voice: Voice | undefined
  /** The first recording made the voice. */
  onCreated?: (id: string) => void
  /** Its last recording was removed, and the voice with it. */
  onGone?: () => void
}) {
  const navigate = useNavigate()
  const change = useChange()
  const remove = useChange<Changed>()
  // The name, until the first recording creates the voice with it.
  const [newName, setNewName] = React.useState("")
  const recordings = voice?.recordings.filter((r) => r.mood === "base") ?? []
  const [recording, setRecording] = React.useState(false)
  // Uploads go one after another, so a new voice is created only once.
  const add = async (
    files: { file: Blob; filename: string }[],
    source: "upload" | "mic"
  ) => {
    let id = voice?.id
    for (const f of files) {
      const v = await change
        .mutateAsync(() =>
          api.addRecording({
            voice: id,
            name: newName,
            mood: "base",
            source,
            ...f,
          })
        )
        .catch(() => null)
      if (!v) return
      if (!id) onCreated?.(v.id)
      id = v.id
    }
  }
  const files = useFilePicker(
    (list) =>
      void add(
        list.map((file) => ({ file, filename: file.name })),
        "upload"
      )
  )

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-row items-center gap-3">
        <VoiceName
          name={voice?.name ?? newName}
          onSave={(name) =>
            voice
              ? change.mutate(() => api.patchVoice(voice.id, { name }))
              : setNewName(name)
          }
        />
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
                onStop={(wav) => {
                  void add([{ file: wav, filename: "recording.wav" }], "mic")
                  setRecording(false)
                }}
              />
            </>
          ) : (
            <>
              <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-6 text-center">
                <p className="font-medium">
                  {canRecord()
                    ? "Upload audio or record it here"
                    : "Upload audio"}
                </p>
                <p className="text-sm text-muted-foreground">
                  One person, clear speech, any length. Gobsmith finds the best
                  5–15 second sentences to use.
                </p>
              </div>
              <div
                className={
                  canRecord()
                    ? "grid grid-cols-2 rounded-lg border bg-background p-1 shadow-xs"
                    : "grid rounded-lg border bg-background p-1 shadow-xs"
                }
              >
                <Button
                  variant="ghost"
                  disabled={change.isPending}
                  onClick={files.open}
                >
                  {change.isPending ? <Spinner /> : <Upload />} Upload files
                </Button>
                {canRecord() && (
                  <Button variant="ghost" onClick={() => setRecording(true)}>
                    <Mic /> Record audio
                  </Button>
                )}
              </div>
              {files.input}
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
                  {r.status === "pending" ? (
                    <Spinner />
                  ) : r.status === "failed" ? (
                    <TriangleAlert className="size-4" />
                  ) : (
                    <AudioLines className="size-4" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {r.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {r.status === "pending"
                      ? "Transcribing…"
                      : r.status === "failed"
                        ? "Didn't finish"
                        : `${clock(r.seconds)} · ${r.sentences.filter((s) => s.usable).length} usable sentences`}
                  </span>
                </span>
                {r.status === "failed" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      change.mutate(() => api.retryRecording(r.id))
                    }
                  >
                    Retry
                  </Button>
                )}
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Remove"
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate(() => api.removeRecording(r.id), {
                      onSuccess: (c) => "deleted" in c && onGone?.(),
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-row items-center justify-end gap-3 border-t pt-4">
            <Button
              disabled={!voice || !recordings.some((r) => r.status === "ready")}
              onClick={() =>
                voice &&
                navigate({
                  to: "/voices/$voiceId/edit",
                  params: { voiceId: voice.id },
                })
              }
            >
              Choose clips
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
