import * as React from "react"
import { Loader2, Pause, Play } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"

/**
 * One audio element for the whole app, so starting a clip always stops the
 * last one: auditioning means hearing one take at a time.
 */
type Player = {
  current: string | null
  playing: boolean
  progress: number
  toggle: (src: string) => void
  stop: () => void
  /** Jump to a point in the loaded clip, from 0 to 1. */
  seek: (fraction: number) => void
}

const PlayerContext = React.createContext<Player | null>(null)

/** The one audio element. It lives outside React: it's the browser's, not state. */
const audio = new Audio()

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = React.useState<string | null>(null)
  const [playing, setPlaying] = React.useState(false)
  const [progress, setProgress] = React.useState(0)

  React.useEffect(() => {
    let frame = 0
    const tick = () => {
      setProgress(audio.duration ? audio.currentTime / audio.duration : 0)
      frame = requestAnimationFrame(tick)
    }
    const onPlay = () => {
      setPlaying(true)
      frame = requestAnimationFrame(tick)
    }
    const onStop = () => {
      setPlaying(false)
      cancelAnimationFrame(frame)
    }
    const onEnded = () => {
      onStop()
      setProgress(0)
    }
    audio.addEventListener("play", onPlay)
    audio.addEventListener("pause", onStop)
    audio.addEventListener("ended", onEnded)
    return () => {
      audio.removeEventListener("play", onPlay)
      audio.removeEventListener("pause", onStop)
      audio.removeEventListener("ended", onEnded)
      cancelAnimationFrame(frame)
    }
  }, [])

  const player = React.useMemo<Player>(
    () => ({
      current,
      playing,
      progress,
      toggle(src) {
        if (current === src && !audio.paused) return audio.pause()
        if (current !== src) {
          audio.src = src
          setCurrent(src)
          setProgress(0)
        }
        void audio.play()
      },
      stop() {
        audio.pause()
        audio.currentTime = 0
      },
      seek(fraction) {
        if (audio.duration) audio.currentTime = fraction * audio.duration
        setProgress(fraction)
      },
    }),
    [current, playing, progress]
  )

  return <PlayerContext value={player}>{children}</PlayerContext>
}

export function usePlayer() {
  const player = React.use(PlayerContext)
  if (!player) throw new Error("usePlayer needs a PlayerProvider")
  return player
}

/** This clip's state in the shared player. */
export function useClip(src: string) {
  const player = usePlayer()
  const active = player.current === src
  return {
    playing: active && player.playing,
    progress: active ? player.progress : 0,
    toggle: () => player.toggle(src),
  }
}

const decoded = new Map<string, Promise<AudioBuffer>>()

/** Each clip is fetched and decoded once, then shared. Clip files never change. */
export function decode(src: string) {
  const file = src.split("?")[0]
  let audio = decoded.get(file)
  if (!audio) {
    audio = fetch(file)
      .then((r) => r.arrayBuffer())
      .then((buf) => new OfflineAudioContext(1, 1, 24000).decodeAudioData(buf))
    decoded.set(file, audio)
  }
  return audio
}

function loadPeaks(src: string, bars: number) {
  return decode(src).then((audio) => {
    const data = audio.getChannelData(0)
    const size = Math.floor(data.length / bars)
    const out: number[] = []
    for (let i = 0; i < bars; i++) {
      let sum = 0
      for (let j = i * size; j < (i + 1) * size; j++) sum += data[j] ** 2
      out.push(Math.sqrt(sum / size))
    }
    // Square-root scaling so quiet speech still reads as speech.
    const top = Math.max(...out, 0.001)
    return out.map((v) => Math.max(0.08, Math.sqrt(v / top)))
  })
}

/**
 * The clip's real waveform, drawn as one continuous pen scribble: up and
 * down, as tall as the speech is loud. Played audio is drawn darker, and the
 * line boils (redraws with a slight wobble) while it plays. Click to play.
 */
export function Waveform({
  src,
  bars = 64,
  className,
  decorative,
  onSeek,
  label = "Position",
}: {
  src: string
  /** How many strokes up and down. */
  bars?: number
  className?: string
  /** Inside another control: draw only, don't take clicks. */
  decorative?: boolean
  /**
   * Makes it a scrubber: click or drag to a point (0 to 1), or use the arrow
   * keys. Without it, a click plays or pauses.
   */
  onSeek?: (fraction: number) => void
  /** The scrubber's accessible name. */
  label?: string
}) {
  const clip = useClip(src)
  // Peaks belong to the src they were drawn from; until a new src's arrive, it's flat.
  const [drawn, setDrawn] = React.useState<{ src: string; peaks: number[] }>()
  const peaks = drawn?.src === src ? drawn.peaks : null
  const ref = React.useRef<HTMLElement>(null)
  const [{ w, h }, setSize] = React.useState({ w: 0, h: 0 })
  const frame = useBoil(clip.playing)
  const id = React.useId()

  React.useEffect(() => {
    if (!src) return
    let live = true
    loadPeaks(src, bars).then((p) => live && setDrawn({ src, peaks: p }))
    return () => {
      live = false
    }
  }, [src, bars])
  React.useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) =>
      setSize({ w: e.contentRect.width, h: e.contentRect.height })
    )
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [])

  const d = w && h ? scribble(peaks ?? Array(bars).fill(0.08), w, h, frame) : ""
  const at = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
  }
  const role = decorative
    ? { "aria-hidden": true }
    : onSeek
      ? {
          role: "slider",
          tabIndex: 0,
          "aria-label": label,
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": Math.round(clip.progress * 100),
          onPointerDown(e: React.PointerEvent) {
            e.currentTarget.setPointerCapture(e.pointerId)
            onSeek(at(e))
          },
          onPointerMove(e: React.PointerEvent) {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) onSeek(at(e))
          },
          onKeyDown(e: React.KeyboardEvent) {
            const step = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key]
            if (step === undefined) return
            e.preventDefault()
            onSeek(Math.min(1, Math.max(0, clip.progress + step)))
          },
        }
      : {
          type: "button" as const,
          onClick: clip.toggle,
          "aria-label": clip.playing ? "Pause" : "Play",
        }
  const Root = decorative ? "span" : onSeek ? "div" : "button"
  return (
    <Root
      ref={ref as never}
      {...role}
      className={cn(
        "block h-10 w-full cursor-pointer outline-none",
        onSeek &&
          "touch-none rounded-md focus-visible:ring-3 focus-visible:ring-ring/50",
        className
      )}
    >
      <svg width={w} height={h} className="block overflow-visible">
        <clipPath id={id}>
          <rect y={-4} width={w * clip.progress} height={h + 8} />
        </clipPath>
        {[false, true].map((played) => (
          <path
            key={String(played)}
            d={d}
            clipPath={played ? `url(#${id})` : undefined}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn(
              "fill-none transition-colors",
              played
                ? "stroke-primary"
                : clip.playing
                  ? "stroke-foreground/35"
                  : "stroke-foreground/25"
            )}
          />
        ))}
      </svg>
    </Root>
  )
}

/** The scribble: alternate up and down through the peaks, as one smooth line. */
function scribble(peaks: number[], w: number, h: number, frame: number) {
  const pts = peaks.map((p, i): [number, number] => {
    const amp = Math.max(p, 0.06) * (h / 2) * 0.92
    return [
      (i / (peaks.length - 1)) * (w - 2) + 1 + wobble(i, frame),
      h / 2 + (i % 2 ? amp : -amp) + wobble(i + 50, frame),
    ]
  })
  // Catmull-Rom through the points, as cubic Béziers.
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [
      pts[i - 1] ?? pts[i],
      pts[i],
      pts[i + 1],
      pts[i + 2] ?? pts[i + 1],
    ]
    d += `C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`
  }
  return d
}

/** A pen's wobble: up to a pixel and a half, fixed per point and frame. */
function wobble(i: number, frame: number) {
  const x = Math.sin(i * 12.9898 + frame * 78.233) * 43758.5453
  return ((x - Math.floor(x)) * 2 - 1) * 1.5
}

/** Hand-drawn "boil": cycle three frames while on, hold still otherwise. */
function useBoil(on: boolean) {
  const [frame, setFrame] = React.useState(0)
  React.useEffect(() => {
    if (!on) return
    const t = setInterval(() => setFrame((f) => (f + 1) % 3), 140)
    return () => clearInterval(t)
  }, [on])
  return frame
}

export function PlayButton({
  src,
  size = "icon-sm",
  variant = "secondary",
  rounded = true,
  className,
}: {
  src: string
  size?: "icon-xs" | "icon-sm" | "icon" | "icon-lg"
  variant?: "secondary" | "default" | "outline" | "ghost"
  rounded?: boolean
  className?: string
}) {
  const clip = useClip(src)
  return (
    <Button
      size={size}
      variant={clip.playing ? "default" : variant}
      onClick={clip.toggle}
      aria-label={clip.playing ? "Pause" : "Play"}
      className={cn(rounded && "rounded-full", className)}
    >
      {clip.playing ? <Pause /> : <Play />}
    </Button>
  )
}

/** The main play control in a detail page's audio player. */
export function PlayerPlayButton({
  src,
  name,
  onPlay,
  disabled,
  busy,
}: {
  src: string
  name: string
  onPlay: () => void
  disabled?: boolean
  busy?: boolean
}) {
  const clip = useClip(src)
  return (
    <Button
      size="icon-lg"
      className="shrink-0 rounded-full"
      onClick={onPlay}
      disabled={disabled || busy}
      aria-label={busy ? "Generating" : clip.playing ? "Pause" : `Play ${name}`}
    >
      {busy ? (
        <Loader2 className="animate-spin" />
      ) : clip.playing ? (
        <Pause />
      ) : (
        <Play />
      )}
    </Button>
  )
}

/** Elapsed time, a seekable waveform, and total duration. */
export function PlayerScrubber({
  src,
  seconds,
  onPlay,
  className,
}: {
  src: string
  seconds: number | null
  onPlay?: () => void
  className?: string
}) {
  const player = usePlayer()
  const loaded = player.current === src
  const total = seconds ?? 0
  return (
    <div
      className={cn(
        "flex items-center gap-3 text-xs text-muted-foreground tabular-nums",
        className
      )}
    >
      <span className="w-8 shrink-0 text-right">
        {time(loaded ? player.progress * total : 0)}
      </span>
      <Waveform
        src={src}
        bars={56}
        onSeek={(fraction) => {
          if (loaded) player.seek(fraction)
          else onPlay?.()
        }}
        className="h-9 min-w-0 flex-1"
      />
      <span className="w-8 shrink-0">
        {seconds !== null ? time(total) : "–:––"}
      </span>
    </div>
  )
}

const time = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`
