import * as React from "react"
import { cn } from "cn"

/**
 * Doodles move like a flipbook: whole drawings swapped on a slow tick, never
 * tweened. While playing, `frame` steps through `length` frames and wraps;
 * stopped, it's null.
 */
export function useFlipbook(length: number, playingAtFirst = false) {
  const [frame, setFrame] = React.useState<number | null>(
    playingAtFirst ? 0 : null
  )
  const playing = frame !== null
  React.useEffect(() => {
    if (!playing) return
    const t = setInterval(() => setFrame((f) => ((f ?? 0) + 1) % length), 170)
    return () => clearInterval(t)
  }, [playing, length])
  return {
    frame,
    start: () => setFrame(0),
    stop: () => setFrame(null),
  }
}

/**
 * Doodles that aren't mouths, drawn like them: thin, even strokes in the
 * foreground colour, no fills.
 */
function Doodle({
  viewBox,
  className,
  children,
}: {
  viewBox: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <svg
      viewBox={viewBox}
      aria-hidden
      className={cn("overflow-visible", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

/** A line that keeps its width at any size, like the mouths'. */
const Line = ({ d }: { d: string }) => (
  <path d={d} vectorEffect="non-scaling-stroke" />
)

/**
 * Sound coming off the mic: wobbly arcs either side of its head, each
 * [side, gap from the cradle, half-height, bulge, lean]. Every frame is drawn
 * differently, and a little lopsided, so flipping through them looks
 * hand-made.
 */
type Wave = [side: -1 | 1, gap: number, h: number, bulge: number, lean?: number]
const SOUND: Wave[][] = [
  [
    [-1, 2, 5, 3],
    [1, 2, 5.5, 3.2, 0.6],
  ],
  [
    [-1, 2, 6, 3.5, -0.5],
    [-1, 7, 9, 4.5],
    [1, 2.5, 6, 3.5],
    [1, 7.5, 8.5, 4.5, 0.8],
  ],
  [
    [-1, 1.5, 5, 3],
    [-1, 6.5, 8.5, 4],
    [-1, 11.5, 11, 5, 1],
    [1, 2, 5.5, 3],
    [1, 7, 9, 4.2, -0.6],
    [1, 12, 10.5, 5],
  ],
  [
    [-1, 3, 7, 4, 1],
    [1, 2, 5, 3],
    [1, 7, 8, 4],
  ],
  [
    [-1, 2, 5.5, 3.2],
    [-1, 7, 8, 4.4, -0.8],
    [1, 3, 7, 4, 0.6],
  ],
]
export const MIC_FRAMES = SOUND.length

/** One arc, bulging away from the mic. */
function wave([side, gap, h, bulge, lean = 0]: Wave) {
  const cy = 20
  const x = side < 0 ? 6 - gap : 42 + gap
  const k = side * bulge
  return `M${x + lean} ${cy - h} C${x + k} ${cy - h / 3} ${x + k} ${cy + h / 3} ${x} ${cy + h}`
}

/** A stand microphone, with sound coming off it on `frame` (none if null). */
export function MicDoodle({
  frame = null,
  className,
}: {
  frame?: number | null
  className?: string
}) {
  return (
    <Doodle viewBox="0 0 48 64" className={className}>
      {/* The head, and its grille. */}
      <Line d="M16 14 C16 3.5 32 3.5 32 14 L32 26 C32 36.5 16 36.5 16 26 Z" />
      <Line d="M16.5 15 C21 13.8 27 13.8 31.5 15" />
      <Line d="M16.5 20 C21 18.8 27 18.8 31.5 20" />
      <Line d="M16.5 25 C21 23.8 27 23.8 31.5 25" />
      {/* The cradle, stem and foot. */}
      <Line d="M10 23 C9.5 47 38.5 47 38 23" />
      <Line d="M24 41.5 C24.4 46 23.7 50 24 55" />
      <Line d="M14 57.5 C20 55 28 55 34 57.5" />
      {frame !== null &&
        SOUND[frame % SOUND.length].map((w, i) => <Line key={i} d={wave(w)} />)}
    </Doodle>
  )
}

/** A cassette tape: shell, label line, the window with its two reels, and the bump at the bottom. */
export function TapeDoodle({ className }: { className?: string }) {
  return (
    <Doodle viewBox="0 0 64 44" className={className}>
      <Line d="M7 4 C4.5 4.2 3.2 5.4 3 8 L3.2 36.5 C3.3 39 4.6 40.2 7 40 L57 40.2 C59.5 40 60.8 38.8 61 36 L60.8 7.5 C60.7 5.2 59.4 4 57 4.1 Z" />
      <Line d="M11 10 C24 9.4 40 9.4 53 10" />
      <Line d="M16.5 14.5 C27 14 37 14 47.5 14.6 C48.6 18 48.6 21.5 47.6 25 C37 25.6 27 25.6 16.4 25 C15.6 21.5 15.6 18 16.5 14.5 Z" />
      <Line d="M19.5 19.8 a4.3 4.3 0 1 0 8.6 0 a4.3 4.3 0 1 0 -8.6 0" />
      <Line d="M22.3 19.8 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0" />
      <Line d="M35.9 19.8 a4.3 4.3 0 1 0 8.6 0 a4.3 4.3 0 1 0 -8.6 0" />
      <Line d="M38.7 19.8 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0" />
      <Line d="M28.1 22.5 C31 23.2 33 23.2 35.9 22.5" />
      <Line d="M14.5 40 C15.8 37 17 34.5 18.5 32 L45.5 32.2 C47 34.6 48.3 37 49.5 40" />
      <Line d="M23 36.2 a1.2 1.2 0 1 0 2.4 0 a1.2 1.2 0 1 0 -2.4 0" />
      <Line d="M38.6 36.2 a1.2 1.2 0 1 0 2.4 0 a1.2 1.2 0 1 0 -2.4 0" />
    </Doodle>
  )
}

/** A four-pointed twinkle. */
export function SparkleDoodle({ className }: { className?: string }) {
  return (
    <Doodle viewBox="-6 -6 12 12" className={className}>
      <Line d="M0 -5 C0.4 -1.2 1.2 -0.4 5 0 C1.2 0.4 0.4 1.2 0 5 C-0.4 1.2 -1.2 0.4 -5 0 C-1.2 -0.4 -0.4 -1.2 0 -5 Z" />
    </Doodle>
  )
}
