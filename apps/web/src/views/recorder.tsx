import * as React from "react"
import { ChevronDown, Mic, Square } from "lucide-react"
import { cn } from "cn"
import type { Recording } from "@/api/types"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/**
 * Recording parts shared by the new recorded voice page and the recorded
 * editor: the script to read, the mic bar, and how a recording is labelled.
 */

/** What to read, per mood: plain for the base voice, in character for a mood. */
export const SCRIPTS: Record<string, string> = {
  base: "The kettle clicked off just as the post arrived. Two letters, a parcel for next door, and a leaflet about the bin collection changing to Thursdays. I put the parcel by the door so I wouldn't forget it, made the tea, and sat down to open the letters properly. One was from the bank. The other, handwritten, had a stamp I didn't recognise at all.",
  mood: "Read this the way this mood sounds. Now, gather round, because this one's true, or near enough. There was a lighthouse keeper up the coast who swore the lamp went out every night at ten past three, on the dot, and came back on by itself a minute later. Nobody believed him, until the night the inspector stayed over.",
}

export const scriptFor = (moodId: string) =>
  moodId === "base" ? SCRIPTS.base : SCRIPTS.mood

/**
 * Browsers only give pages the mic in a secure context (HTTPS or localhost),
 * so over plain HTTP on the LAN only uploads are offered.
 */
export const canRecord = () =>
  window.isSecureContext && !!navigator.mediaDevices?.getUserMedia

/**
 * A mic, opened on mount (so permission is asked and the devices are known
 * up front) and reopened when the device changes. Samples are only kept
 * between `start` and `stop`, which hands them back as a WAV: the server
 * converts it (it can't read the browser's compressed formats). Changing
 * device mid-take starts over.
 */
function useRecorder(device: string) {
  const chunks = React.useRef<Float32Array[]>([])
  const rate = React.useRef(48000)
  // When the take began, or null when not recording. The audio callback
  // can't read state, so it checks the ref that mirrors this.
  const [startedAt, setStartedAt] = React.useState<number | null>(null)
  const keeping = React.useRef(false)
  const [now, setNow] = React.useState(0)
  const [ready, setReady] = React.useState(false)
  const [devices, setDevices] = React.useState<MediaDeviceInfo[]>([])
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let stream: MediaStream | undefined
    let context: AudioContext | undefined
    let live = true
    navigator.mediaDevices
      .getUserMedia({
        audio: {
          deviceId: device ? { exact: device } : undefined,
          // Raw voice: processing meant for calls colours the clone.
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      })
      .then(async (s) => {
        stream = s
        if (!live) return s.getTracks().forEach((t) => t.stop())
        setDevices(
          (await navigator.mediaDevices.enumerateDevices()).filter(
            (d) => d.kind === "audioinput"
          )
        )
        context = new AudioContext()
        rate.current = context.sampleRate
        const source = context.createMediaStreamSource(s)
        // ScriptProcessor is deprecated but needs no separate worklet module,
        // and it's plenty for one mono stream.
        const tap = context.createScriptProcessor(4096, 1, 1)
        tap.onaudioprocess = (e) => {
          if (keeping.current)
            chunks.current.push(
              new Float32Array(e.inputBuffer.getChannelData(0))
            )
        }
        source.connect(tap)
        tap.connect(context.destination)
        keeping.current = false
        setStartedAt(null)
        setReady(true)
      })
      .catch((e: Error) => setError(e.message))
    return () => {
      live = false
      setReady(false)
      stream?.getTracks().forEach((t) => t.stop())
      void context?.close()
    }
  }, [device])

  React.useEffect(() => {
    if (startedAt === null) return
    const tick = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(tick)
  }, [startedAt])

  return {
    ready,
    recording: startedAt !== null,
    elapsed:
      startedAt === null
        ? 0
        : Math.max(0, Math.floor((now - startedAt) / 1000)),
    devices,
    error,
    start: () => {
      chunks.current = []
      keeping.current = true
      setNow(Date.now())
      setStartedAt(Date.now())
    },
    stop: () => {
      keeping.current = false
      setStartedAt(null)
      return wav(chunks.current, rate.current)
    },
  }
}

/** Mono float samples as a 16-bit PCM WAV file. */
function wav(chunks: Float32Array[], rate: number) {
  const length = chunks.reduce((n, c) => n + c.length, 0)
  const view = new DataView(new ArrayBuffer(44 + length * 2))
  const text = (at: number, s: string) =>
    [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, "RIFF")
  view.setUint32(4, 36 + length * 2, true)
  text(8, "WAVEfmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, "data")
  view.setUint32(40, length * 2, true)
  let at = 44
  for (const chunk of chunks)
    for (const x of chunk) {
      view.setInt16(at, Math.max(-1, Math.min(1, x)) * 0x7fff, true)
      at += 2
    }
  return new Blob([view.buffer], { type: "audio/wav" })
}

function MicPicker({
  device,
  devices,
  onDevice,
  className,
}: {
  device: string
  devices: MediaDeviceInfo[]
  onDevice: (id: string) => void
  className?: string
}) {
  const current =
    devices.find((d) => d.deviceId === device) ??
    devices.find((d) => d.deviceId === "default") ??
    devices[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className={cn("min-w-0 text-muted-foreground", className)}
          />
        }
      >
        <Mic />
        <span className="truncate">{current?.label || "Microphone"}</span>
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuRadioGroup
          value={current?.deviceId ?? ""}
          onValueChange={(v) => onDevice(v as string)}
        >
          {devices.map((d) => (
            <DropdownMenuRadioItem
              key={d.deviceId}
              value={d.deviceId}
              closeOnClick
            >
              {d.label || "Microphone"}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The mic bar: device, record or stop, time. The mic opens when it appears,
 * but recording waits for the record button; switching mic starts over.
 */
export function RecordBar({
  onStop,
  className,
}: {
  onStop: (wav: Blob) => void
  className?: string
}) {
  const [device, setDevice] = React.useState("")
  const rec = useRecorder(device)
  return (
    <div
      className={cn(
        "flex flex-row items-center gap-3 rounded-lg border bg-background p-2 shadow-xs",
        className
      )}
    >
      {rec.error ? (
        <span className="flex-1 px-2 text-sm text-destructive">
          {rec.error}
        </span>
      ) : (
        <MicPicker
          device={device}
          devices={rec.devices}
          onDevice={setDevice}
          className="flex-1 justify-start"
        />
      )}
      {rec.recording ? (
        <Button
          variant="destructive"
          className="w-20 bg-red-500 text-white hover:bg-red-500/90 dark:bg-red-500"
          aria-label="Stop recording"
          disabled={rec.elapsed < 1}
          onClick={() => onStop(rec.stop())}
        >
          <Square className="fill-current" />
        </Button>
      ) : (
        <Button
          className="w-20"
          aria-label="Start recording"
          disabled={!!rec.error || !rec.ready}
          onClick={rec.start}
        >
          <span className="size-3 rounded-full bg-red-500" />
        </Button>
      )}
      <span className="flex-1 pr-2 text-right text-sm text-muted-foreground tabular-nums">
        {rec.recording ? clock(rec.elapsed) : rec.ready ? "Ready" : ""}
      </span>
    </div>
  )
}

/** The script to read. */
export function Script({
  moodId,
  className,
}: {
  moodId: string
  className?: string
}) {
  return (
    <div
      className={cn(
        "overflow-y-auto text-lg leading-relaxed text-pretty text-muted-foreground",
        className
      )}
    >
      {scriptFor(moodId)}
    </div>
  )
}

/** Pick audio files to upload: a hidden file input behind a button. */
export function useFilePicker(onFiles: (files: File[]) => void) {
  const input = React.useRef<HTMLInputElement>(null)
  return {
    open: () => input.current?.click(),
    input: (
      <input
        ref={input}
        type="file"
        accept="audio/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])])
          e.target.value = ""
        }}
      />
    ),
  }
}

export const sourceLabel = (r: Recording) =>
  `${r.source === "upload" ? "Uploaded" : "Recorded"} · ${clock(r.seconds)}`

export const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
