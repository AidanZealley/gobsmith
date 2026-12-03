import { Check, FileAudio, RotateCcw, Sparkles } from "lucide-react"
import { cn } from "cn"
import { useTheme } from "@/components/theme-provider"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DIFFERENT_PERSON, SAME_PERSON, type VoiceSummary } from "@/api/types"
import { MouthDoodle, useTalk } from "./mouths"

/**
 * The doodled mouth and the name. Hovering it makes the mouth talk. In a
 * collapsed sidebar only the mouth shows.
 */
export function Logo() {
  const talk = useTalk()
  return (
    <span
      className="flex items-center gap-1.5"
      onPointerEnter={talk.start}
      onPointerLeave={talk.stop}
    >
      <MouthDoodle index={talk.mouth} className="h-6 w-[2.2rem] shrink-0" />
      <span className="-mt-0.5 text-lg font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
        gobsmith
      </span>
    </span>
  )
}

/** Light or dark, as shown, and a switch to the other. */
export function useColorMode() {
  const { theme, setTheme } = useTheme()
  const dark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)
  return { dark, toggle: () => setTheme(dark ? "light" : "dark") }
}

/** Same person or not, using the calibrated thresholds from the research. */
export function SimilarityBadge({ value }: { value: number }) {
  const [label, variant] =
    value >= SAME_PERSON
      ? (["Same person", "secondary"] as const)
      : value < DIFFERENT_PERSON
        ? (["Different person", "destructive"] as const)
        : (["Unsure", "outline"] as const)
  return (
    <Badge variant={variant} className="tabular-nums">
      {value.toFixed(2)} · {label}
    </Badge>
  )
}

/** A mood made against an older default take. */
export function RecastBadge({ className }: { className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Badge variant="outline" className={cn("bg-background", className)} />
        }
      >
        <RotateCcw /> Needs recast
      </TooltipTrigger>
      <TooltipContent>
        The base voice has changed since this mood was made, so it may no longer
        sound like the same person. Open it to recast it.
      </TooltipContent>
    </Tooltip>
  )
}

export function SourceBadge({ voice }: { voice: Pick<VoiceSummary, "kind"> }) {
  return (
    <Badge variant="outline">
      {voice.kind === "designed" ? <Sparkles /> : <FileAudio />}
      {voice.kind === "designed" ? "Designed" : "Recorded"}
    </Badge>
  )
}

/** A stable hue per voice, for its monogram and anything tinted to match. */
function hueOf(voice: { id: string }) {
  let h = 0
  for (const c of voice.id) h = (h * 17 + c.charCodeAt(0)) % 360
  return h
}

/** A stable monogram tinted per voice. */
export function Monogram({
  voice,
  className,
}: {
  /** No id yet for a voice that isn't saved. */
  voice: { id?: string; name: string }
  className?: string
}) {
  const initials = (voice.name || "New voice")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
  const h = hueOf({ id: voice.id ?? "" })
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-lg text-sm font-semibold",
        className
      )}
      style={{
        background: `oklch(0.9 0.06 ${h})`,
        color: `oklch(0.35 0.08 ${h})`,
      }}
    >
      {initials}
    </span>
  )
}

/**
 * A clip's place in its mood: Active if it's the one setting how the mood
 * sounds, otherwise a button to make it so. Takes and recordings share it.
 */
export function UseButton({
  active,
  mood,
  onUse,
}: {
  active: boolean
  mood: string
  onUse: () => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          active ? (
            <Badge className="h-7 w-18 px-2.5" />
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="w-18"
              onClick={onUse}
            />
          )
        }
      >
        {active ? (
          <>
            <Check /> Active
          </>
        ) : (
          "Use"
        )}
      </TooltipTrigger>
      <TooltipContent>
        {active
          ? `This sets how ${mood} sounds`
          : `Make this set how ${mood} sounds`}
      </TooltipContent>
    </Tooltip>
  )
}

/** Pressed toggles: a neutral outline rather than the theme colour. */
export const PRESSED = "aria-pressed:border-foreground/40 aria-pressed:bg-muted"
