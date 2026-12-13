import * as React from "react"
import {
  AudioLines,
  ChevronUp,
  Download,
  Loader2,
  Pause,
  Play,
  Save,
} from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { LoadingButton } from "@/components/loading-button"
import { Textarea } from "@/components/ui/textarea"
import type { Mood } from "@/api/types"
import { useClip, PlayerPlayButton, PlayerScrubber } from "@/components/player"
import { moodGist, type Line } from "./voice-kit"

/**
 * The voice page's player: the line, play beside the waveform scrubber, and the moods
 * as tracks. A card beside the page on wide screens; a bar along the bottom
 * on narrow ones, which expands to the line and tracks.
 */

export function PlayerPanel({ line }: { line: Line }) {
  return (
    <section
      aria-labelledby="samples"
      className="flex flex-col gap-4 rounded-2xl border bg-background p-5"
    >
      <SamplesHeader line={line} id="samples" />
      <LineField line={line} />
      <div className="flex flex-row items-center gap-3">
        <PlayButton line={line} />
        <Scrubber line={line} className="min-w-0 flex-1" />
        <DownloadButton line={line} />
      </div>
      <LineError line={line} />
      <Tracks line={line} />
    </section>
  )
}

export function PlayerBar({ line }: { line: Line }) {
  const [open, setOpen] = React.useState(false)
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/80 backdrop-blur-lg md:left-(--sidebar-width) md:group-has-data-[state=collapsed]/sidebar-wrapper:left-(--sidebar-width-icon) lg:hidden">
      {open && (
        <div className="max-h-[65svh] overflow-y-auto border-b">
          <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-5">
            <SamplesHeader line={line} />
            <LineField line={line} />
            <LineError line={line} />
            <Tracks line={line} />
          </div>
        </div>
      )}
      <div className="mx-auto grid max-w-2xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3">
        <PlayButton line={line} />
        <div className="flex min-w-0 flex-col items-center gap-1">
          <span className="max-w-full truncate text-sm font-medium">
            {line.mood.name}
          </span>
          <Scrubber line={line} className="w-full" />
        </div>
        <div className="flex items-center gap-1">
          <DownloadButton line={line} />
          <Button
            size="icon"
            variant="ghost"
            aria-label={open ? "Hide voice samples" : "Show voice samples"}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            <ChevronUp
              className={cn("transition-transform", open && "rotate-180")}
            />
          </Button>
        </div>
      </div>
    </div>
  )
}

function SamplesHeader({ line, id }: { line: Line; id?: string }) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <h2 id={id} className="font-semibold tracking-tight">
        Voice samples
      </h2>
      {(line.canSave || line.saving) && (
        <Button
          size="xs"
          variant="outline"
          disabled={line.saving}
          onClick={line.save}
        >
          {line.saving ? <Loader2 className="animate-spin" /> : <Save />}
          {line.saving ? "Saving…" : "Save script"}
        </Button>
      )}
    </div>
  )
}

/** What every sample says. Enter plays it. */
function LineField({ line }: { line: Line }) {
  return (
    <Textarea
      aria-label={`What ${line.voice.name} says`}
      value={line.text}
      readOnly={line.saving}
      onChange={(e) => line.setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || e.shiftKey) return
        e.preventDefault()
        if (line.text.trim() && !line.busy) line.play()
      }}
      placeholder={`Something for ${line.voice.name} to say`}
      rows={1}
      className="field-sizing-content min-h-20 resize-none bg-background px-3.5 py-3 text-base leading-snug md:text-base"
    />
  )
}

function LineError({ line }: { line: Line }) {
  if (!line.error) return null
  return <p className="text-sm text-destructive">{line.error}</p>
}

function PlayButton({ line }: { line: Line }) {
  return (
    <PlayerPlayButton
      src={line.src}
      name={line.mood.name}
      onPlay={line.play}
      disabled={!line.text.trim()}
      busy={line.busy}
    />
  )
}

function Scrubber({ line, className }: { line: Line; className?: string }) {
  return (
    <PlayerScrubber
      src={line.src}
      seconds={line.seconds}
      onPlay={line.text.trim() && !line.busy ? line.play : undefined}
      className={className}
    />
  )
}

/** Save the current mood's line, speaking it first if it hasn't been. */
function DownloadButton({ line }: { line: Line }) {
  const [downloading, setDownloading] = React.useState(false)
  return (
    <LoadingButton
      size="icon"
      variant="ghost"
      aria-label={`Download ${line.mood.name}`}
      isLoading={downloading}
      disabled={!line.text.trim() || line.busy}
      onClick={async () => {
        setDownloading(true)
        try {
          await line.download()
        } finally {
          setDownloading(false)
        }
      }}
    >
      <Download />
    </LoadingButton>
  )
}

/** Each mood as a track. Clicking one plays just that mood. */
function Tracks({ line }: { line: Line }) {
  return (
    <ol className="-mx-2 flex flex-col">
      {line.moods.map((m, i) => (
        <Track key={m.id} line={line} mood={m} index={i} />
      ))}
    </ol>
  )
}

function Track({
  line,
  mood,
  index,
}: {
  line: Line
  mood: Mood
  index: number
}) {
  const current = line.mood.id === mood.id
  const clip = useClip(line.srcFor(mood))
  const busy = current && line.busy
  const gist = index === 0 ? null : moodGist(line.voice, mood)
  return (
    <li>
      <button
        onClick={() => (current ? line.play() : line.playMood(mood))}
        disabled={!line.text.trim() || line.busy}
        aria-label={clip.playing ? `Pause ${mood.name}` : `Play ${mood.name}`}
        className="group grid w-full grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted/60"
      >
        <span className="grid place-items-center text-sm text-muted-foreground tabular-nums">
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : clip.playing ? (
            <>
              <AudioLines className="size-4 text-primary group-hover:hidden" />
              <Pause className="hidden size-4 text-foreground group-hover:block" />
            </>
          ) : (
            <>
              <span className="group-hover:hidden">{index + 1}</span>
              <Play className="hidden size-4 text-foreground group-hover:block" />
            </>
          )}
        </span>
        <span className="flex min-w-0 flex-col">
          <span
            className={cn(
              "truncate text-sm font-medium",
              current && "text-primary"
            )}
          >
            {mood.name}
          </span>
          {gist && (
            <span className="truncate text-xs text-muted-foreground first-letter:uppercase">
              {gist}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}
