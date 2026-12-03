import * as React from "react"
import { ChevronDown, Mic, Square } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Recording } from "@/mock/data"

/**
 * Recording parts shared by the new recorded voice page and the recorded
 * editor: the script to read, the mic bar, and how a recording is labelled.
 * The mock doesn't touch the mic: stopping hands back the elapsed time.
 */

/** What to read, per mood: plain for the base voice, in character for a mood. */
export const SCRIPTS: Record<string, string> = {
  base: "The kettle clicked off just as the post arrived. Two letters, a parcel for next door, and a leaflet about the bin collection changing to Thursdays. I put the parcel by the door so I wouldn't forget it, made the tea, and sat down to open the letters properly. One was from the bank. The other, handwritten, had a stamp I didn't recognise at all.",
  mood: "Read this the way this mood sounds. Now, gather round, because this one's true, or near enough. There was a lighthouse keeper up the coast who swore the lamp went out every night at ten past three, on the dot, and came back on by itself a minute later. Nobody believed him, until the night the inspector stayed over.",
}

export const scriptFor = (moodId: string) =>
  moodId === "base" ? SCRIPTS.base : SCRIPTS.mood

const MICS = ["MacBook Pro Microphone", "AirPods Pro", "Shure MV7"]

export function MicPicker({ className }: { className?: string }) {
  const [mic, setMic] = React.useState(MICS[0])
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
        <span className="truncate">{mic}</span>
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuRadioGroup
          value={mic}
          onValueChange={(v) => setMic(v as string)}
        >
          {MICS.map((m) => (
            <DropdownMenuRadioItem key={m} value={m} closeOnClick>
              {m}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Seconds since mount, ticking: the mock's recording clock. */
export function useElapsed() {
  const [s, setS] = React.useState(0)
  React.useEffect(() => {
    const t = setInterval(() => setS((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return s
}

/** The mic bar while recording: device, stop, time. */
export function RecordBar({
  onStop,
  className,
}: {
  onStop: (seconds: number) => void
  className?: string
}) {
  const elapsed = useElapsed()
  return (
    <div
      className={cn(
        "flex flex-row items-center gap-3 rounded-lg border bg-background p-2 shadow-xs",
        className
      )}
    >
      <MicPicker className="flex-1 justify-start" />
      <Button
        variant="destructive"
        className="w-20 bg-red-500 text-white hover:bg-red-500/90 dark:bg-red-500"
        aria-label="Stop recording"
        onClick={() => onStop(elapsed)}
      >
        <Square className="fill-current" />
      </Button>
      <span className="flex-1 pr-2 text-right text-sm text-muted-foreground tabular-nums">
        {clock(elapsed)}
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

export const sourceLabel = (r: Recording) =>
  `${r.source === "upload" ? "Uploaded" : "Recorded"} · ${clock(r.seconds)}`

export const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
