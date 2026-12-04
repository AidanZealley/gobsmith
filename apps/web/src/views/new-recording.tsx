import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  ArrowLeft,
  AudioLines,
  Info,
  Mic,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react"
import { cn } from "cn"
import { audioSrc, type Voice } from "@/api/types"
import { api, useChange, type Changed } from "@/api/voices"
import { MicDoodle } from "@/components/doodles"
import { PlayButton } from "@/components/player"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { Spinner } from "@/components/ui/spinner"
import { count } from "@/lib/utils"
import { CenteredPage } from "./app-shell"
import { UNTITLED, VoiceName } from "./forge"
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
  const [newName, setNewName] = React.useState(UNTITLED)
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

  // Phones get one compact column (the upload panel, a tip, then the
  // recordings once there are some); wider screens put the panel and the
  // recordings side by side.
  return (
    <CenteredPage>
      <div className="flex w-full max-w-2xl flex-col gap-6 md:max-w-5xl">
        <header className="flex flex-row items-center gap-3">
          <VoiceName
            name={voice?.name ?? newName}
            autoFocus={!voice}
            onSave={(name) =>
              voice
                ? change.mutate(() => api.patchVoice(voice.id, { name }))
                : setNewName(name)
            }
          />
        </header>

        {/* One container: the upload side sits straight on it, the
            recordings card inside it (its radius less this padding). */}
        <div className="grid grid-cols-1 gap-3 rounded-[2.25rem] bg-muted/50 p-3 md:grid-cols-2">
          <div className="flex flex-col gap-3 border border-transparent p-5 md:h-[32rem]">
            {recording ? (
              <>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="justify-self-start"
                    onClick={() => setRecording(false)}
                  >
                    <ArrowLeft /> Back
                  </Button>
                  <p className="text-center text-sm font-medium">
                    Read this aloud
                  </p>
                </div>
                <Script
                  moodId="base"
                  className="max-h-[40svh] mask-[linear-gradient(to_bottom,black_80%,transparent)] py-2 md:max-h-none md:min-h-0 md:flex-1"
                />
                <RecordBar
                  onStop={(wav) => {
                    void add([{ file: wav, filename: "recording.wav" }], "mic")
                    setRecording(false)
                  }}
                />
              </>
            ) : (
              <>
                <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-6 text-center md:flex-1">
                  <p className="font-medium text-balance">
                    {canRecord() ? "Upload or record audio" : "Upload audio"}
                  </p>
                  <p className="max-w-sm text-sm text-balance text-muted-foreground">
                    One person, clear speech, any length.
                    <span className="max-md:hidden">
                      {" "}
                      Gobsmith finds the best 5–15 second sentences to use.
                    </span>
                  </p>
                </div>
                <ButtonGroup className="w-full">
                  <Button
                    variant="outline"
                    className="flex-1"
                    disabled={change.isPending}
                    onClick={files.open}
                  >
                    {change.isPending ? <Spinner /> : <Upload />} Upload files
                  </Button>
                  {canRecord() && (
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => setRecording(true)}
                    >
                      <Mic /> Record audio
                    </Button>
                  )}
                </ButtonGroup>
                {files.input}
              </>
            )}
          </div>

          <div
            className={cn(
              "flex min-h-0 flex-col gap-6 rounded-3xl border bg-background p-5 md:max-h-[32rem]",
              recordings.length === 0 && "max-md:hidden"
            )}
          >
            <RecordingDuration
              seconds={recordings.reduce((total, r) => total + r.seconds, 0)}
            />
            {recordings.length > 0 && (
              <ul
                aria-label="Recordings"
                className="-mx-2 flex min-h-0 flex-col gap-2 overflow-y-auto px-2 max-md:max-h-64"
              >
                {recordings.map((r) => (
                  <li key={r.id} className="flex flex-row items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted">
                      {r.status === "pending" ? (
                        <Spinner />
                      ) : r.status === "failed" ? (
                        <TriangleAlert className="size-4" />
                      ) : (
                        <AudioLines className="size-4" />
                      )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm/5 font-medium">
                        {r.name}
                      </span>
                      <span className="text-xs/4 text-muted-foreground">
                        {r.status === "pending"
                          ? "Transcribing…"
                          : r.status === "failed"
                            ? "Didn't finish"
                            : `${clock(r.seconds)} · ${count(r.sentences.filter((s) => s.usable).length, "usable sentence")}`}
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
                    <div className="flex items-center gap-1">
                      <PlayButton
                        src={audioSrc(r.id)}
                        variant="ghost"
                        rounded={false}
                      />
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
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto flex shrink-0 flex-row justify-end bg-background">
              <Button
                className="max-md:w-full"
                disabled={
                  !voice || !recordings.some((r) => r.status === "ready")
                }
                onClick={() =>
                  voice &&
                  navigate({
                    to: "/voices/$voiceId/edit",
                    params: { voiceId: voice.id },
                  })
                }
              >
                Create voice
              </Button>
            </div>
          </div>
        </div>

        <div
          className={cn(
            "flex flex-row items-center gap-4 px-1 md:hidden",
            recordings.length > 0 && "hidden"
          )}
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted ring-1 ring-foreground/10">
            <Info className="size-4 text-muted-foreground" />
          </span>
          <span className="flex flex-col">
            <span className="font-medium">Best with 3 minutes of speech</span>
            <span className="text-sm text-muted-foreground">
              Minimum 5 seconds. Gobsmith picks out the best 5–15 second
              sentences.
            </span>
          </span>
        </div>
      </div>
    </CenteredPage>
  )
}

const durationArc =
  "M24 72C23 66 26 62 26 56C27 48 31 40 37 37C43 31 43 29 48 27C53 25 56 23 62 22C68 20 70 18 78 19C85 19 89 18 94 21C98 23 101 22 107 26C112 30 118 32 122 37C126 43 126 45 130 50C134 54 133 58 136 63C137 66 136 69 137 72"

function RecordingDuration({ seconds }: { seconds: number }) {
  return (
    <figure className="flex shrink-0 flex-col items-center gap-6 pt-2">
      <div className="relative grid h-28 w-44 place-items-center">
        <svg
          viewBox="0 0 160 102"
          className="absolute inset-0 size-full fill-none"
          strokeWidth="1.75"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d={durationArc} className="stroke-foreground/25" />
          {seconds > 0 && (
            <path
              d={durationArc}
              pathLength="180"
              strokeDasharray={`${Math.min(seconds, 180)} 180`}
              className="stroke-foreground"
            />
          )}
        </svg>
        <MicDoodle className="relative top-4 h-12 w-9" />
        <div className="absolute inset-x-0 -bottom-2 flex justify-between px-1 text-center text-xs/4 text-muted-foreground">
          <span className="w-11">
            <span className="block font-medium text-foreground">Min</span>5 sec
          </span>
          <span className="w-11">
            <span className="block font-medium text-foreground">Best</span>3 min
          </span>
        </div>
      </div>
      <figcaption className="mx-4 max-w-sm text-center text-sm text-balance text-muted-foreground">
        For best quality of the cloned voice, provide 3 minutes of samples
      </figcaption>
    </figure>
  )
}
