import * as React from "react"
import { cn } from "cn"
import { useFlipbook } from "./doodles"

/**
 * Gobsmith's doodled mouths: the logo, and the set it talks through on
 * hover. Thin, even strokes in the foreground colour in a 64×44 box, with
 * no fills: every interior is transparent.
 */

type Piece = {
  d: string
  /**
   * A tongue sits in front: lines behind it are hidden where it overlaps.
   * Marks on the tongue (its groove) sit in front too.
   */
  layer?: "tongue" | "on-tongue"
}
type Mouth = { name: string; pieces: Piece[] }

/** The upper lip: two rounded humps meeting in a cupid's bow. */
const upper = (cy: number, top: number, l = 3, r = 61) =>
  `M${l} ${cy} C${l + 5} ${cy - 6} 14 ${top} 22 ${top} C27 ${top} 29 ${top + 2.5} 32 ${top + 3} C35 ${top + 2.5} 37 ${top} 42 ${top} C50 ${top} ${r - 5} ${cy - 6} ${r} ${cy}`
/** The lower lip, one full curve from corner to corner. */
const lower = (cy: number, bottom: number, l = 3, r = 61) =>
  `M${l} ${cy} C${l + 5} ${bottom} ${r - 5} ${bottom} ${r} ${cy}`

/** An opening between the lips: a lens from corner to corner. */
type Lens = { l: number; r: number; cy: number; top: number; bottom: number }
const lens = ({ l, r, cy, top, bottom }: Lens) =>
  `M${l} ${cy} C${l + 10} ${top} ${r - 10} ${top} ${r} ${cy} C${r - 10} ${bottom} ${l + 10} ${bottom} ${l} ${cy} Z`
/** Where a lens's edge is at x: near enough a parabola through its corners. */
function edge(o: Lens, x: number, side: "top" | "bottom") {
  const t = (x - (o.l + o.r) / 2) / ((o.r - o.l) / 2)
  const reach = ((side === "top" ? o.top : o.bottom) - o.cy) * 0.75
  return o.cy + reach * (1 - t * t)
}

/** Rounded teeth hanging from the top edge, or rising from the bottom. */
function scallops(
  o: Lens,
  x0: number,
  x1: number,
  n: number,
  depth: number,
  side: "top" | "bottom" = "top"
) {
  const w = (x1 - x0) / n
  const dir = side === "top" ? 1 : -1
  let d = ""
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w
    const b = a + w
    const ya = edge(o, a, side)
    const yb = edge(o, b, side)
    const tip =
      (dir > 0 ? Math.max(ya, yb) : Math.min(ya, yb)) + dir * depth * 1.3
    d += `M${a} ${ya} C${a + 0.3} ${tip} ${b - 0.3} ${tip} ${b} ${yb} `
  }
  return d
}

/**
 * Square teeth: a gently sagging line from x0 to x1 under the top edge, and
 * dividers from it up to the edge.
 */
function boxes(
  o: Lens,
  x0: number,
  x1: number,
  y: number,
  sag: number,
  dividers: number[]
) {
  const at = (x: number) => {
    const t = (x - x0) / (x1 - x0)
    return y + sag * 4 * t * (1 - t)
  }
  const line = `M${x0} ${y} Q${(x0 + x1) / 2} ${y + sag * 2} ${x1} ${y}`
  return [
    line,
    ...dividers.map((x) => `M${x} ${edge(o, x, "top")} L${x} ${at(x)}`),
  ].join(" ")
}

const TEETH: Lens = { l: 5, r: 59, cy: 20, top: 15, bottom: 27 }
const GOB: Lens = { l: 8, r: 56, cy: 20, top: 9, bottom: 33 }
const GRIN: Lens = { l: 6, r: 58, cy: 15.5, top: 21, bottom: 31 }
const CHATTER: Lens = { l: 6, r: 58, cy: 20, top: 10, bottom: 31 }
const OPEN: Lens = { l: 8, r: 56, cy: 17, top: 8, bottom: 27 }
const LICK: Lens = { l: 7, r: 57, cy: 19, top: 12, bottom: 30 }
const OOH: Lens = { l: 18, r: 46, cy: 23, top: 11, bottom: 35 }
const GAPPY: Lens = { l: 6, r: 58, cy: 20, top: 16.5, bottom: 26 }
const TONGUE: Lens = { l: 8, r: 56, cy: 21, top: 12, bottom: 30 }

const MOUTHS: Mouth[] = [
  {
    name: "Closed",
    pieces: [
      { d: upper(19, 12) },
      { d: lower(19, 31) },
      { d: "M4 19 C20 21.5 44 21.5 60 19" },
    ],
  },
  {
    name: "Teeth",
    pieces: [
      { d: upper(20, 10) },
      { d: lower(20, 37) },
      { d: lens(TEETH) },
      { d: boxes(TEETH, 12, 52, 20.4, 0.8, [18, 25, 32, 39, 46]) },
    ],
  },
  {
    name: "Gob",
    pieces: [
      { d: upper(20, 5) },
      { d: lower(20, 41) },
      { d: lens(GOB) },
      { d: scallops(GOB, 17, 47, 5, 2.2) },
      {
        d: "M15 24.9 C20 23.4 25 23.8 28.5 25.2 C30 25.8 31 26.2 32 26.2 C33 26.2 34 25.8 35.5 25.2 C39 23.8 44 23.4 49 24.9",
      },
    ],
  },
  {
    name: "Grin",
    pieces: [
      {
        d: "M3 13.5 C9 15.5 16 12 23 12.2 C28 12.4 30 13.8 32 14.2 C34 13.8 36 12.4 41 12.2 C48 12 55 15.5 61 13.5",
      },
      { d: "M3 13.5 C7 37 57 37 61 13.5" },
      { d: lens(GRIN) },
      { d: boxes(GRIN, 12, 52, 22.6, 1.4, [19, 25.5, 32, 38.5, 45]) },
    ],
  },
  {
    name: "Chatter",
    pieces: [
      { d: upper(20, 9) },
      { d: lower(20, 39) },
      { d: lens(CHATTER) },
      { d: scallops(CHATTER, 16, 48, 5, 2) },
      { d: scallops(CHATTER, 18, 46, 5, 1.8, "bottom") },
    ],
  },
  {
    name: "Flat",
    pieces: [
      { d: upper(21, 13, 1, 63) },
      { d: lower(21, 31, 1, 63) },
      { d: "M1 21 C20 18.6 44 18.6 63 21" },
    ],
  },
  {
    name: "Raspberry",
    pieces: [
      { d: upper(17, 5) },
      { d: lower(17, 36) },
      { d: lens(OPEN) },
      { d: scallops(OPEN, 20, 46, 4, 1.8) },
      { d: "M14 21 C5 28 4 42 15 42.5 C27 43 33 33 34 23.4", layer: "tongue" },
      { d: "M21 24.5 C21.5 30 20 34 17.5 37", layer: "on-tongue" },
    ],
  },
  {
    // Puckered lips blowing a kiss, with a little heart.
    name: "Kiss",
    pieces: [
      {
        d: "M16 21 C17 14 21 9 26 9.5 C29 10 31 12 32 12.5 C33 12 35 10 38 9.5 C43 9 47 14 48 21",
      },
      { d: "M16 21 C17 30 24 35 32 35 C40 35 47 30 48 21" },
      { d: "M16 21 C22 22.6 28 21.4 32 22.4 C36 21.4 42 22.6 48 21" },
      {
        d: "M25.6 13.4 L26.4 15.8 M38.4 13.4 L37.6 15.8 M27 28.6 L27.6 31.2 M37 28.6 L36.4 31.2",
      },
      {
        d: "M54 9.4 C54 7.2 56.6 6.6 57.2 8.8 C57.8 6.6 60.4 7.2 60.4 9.4 C60.4 11.6 57.2 13.4 57.2 14 C57.2 13.4 54 11.6 54 9.4 Z",
      },
    ],
  },
  {
    name: "Lick",
    pieces: [
      { d: upper(19, 9) },
      { d: lower(19, 37) },
      { d: lens(LICK) },
      { d: scallops(LICK, 34, 51, 3, 1.8) },
      {
        d: "M9.5 19.6 C10 14.6 19 14 24.5 15.6 C30 17.2 36 21.6 34.4 26.8 C29 29 16 28.4 9.5 19.6 Z",
        layer: "tongue",
      },
      { d: "M18 19.4 C23 20 28 22.6 30 26.4", layer: "on-tongue" },
    ],
  },
  {
    name: "Ooh",
    pieces: [
      {
        d: "M12 23 C12 11 18 5 25 6 C28 6.5 30 8 32 9 C34 8 36 6.5 39 6 C46 5 52 11 52 23",
      },
      { d: "M12 23 C12 35 20 41 32 41 C44 41 52 35 52 23" },
      { d: lens(OOH) },
      { d: scallops(OOH, 24, 40, 3, 1.8) },
      {
        d: "M22.5 27.8 C25 27 27.6 27 30 28.2 C31 28.7 33 28.7 34 28.2 C36.4 27 39 27 41.5 27.8",
      },
      { d: scallops(OOH, 27, 37, 2, 1.4, "bottom") },
    ],
  },
  {
    name: "Gappy",
    pieces: [
      { d: upper(20, 12) },
      { d: lower(20, 35) },
      { d: lens(GAPPY) },
      // A line of teeth that stops short: the gap where some are missing.
      { d: boxes(GAPPY, 13, 42, 21.4, 0.6, [20, 27, 34]) },
      { d: `M42 ${edge(GAPPY, 42, "top")} L42 21.4` },
    ],
  },
  {
    name: "Tongue out",
    pieces: [
      { d: upper(21, 5) },
      { d: lower(21, 37) },
      { d: lens(TONGUE) },
      { d: scallops(TONGUE, 20, 44, 3, 2) },
      {
        d: "M21 23.6 C19 32 21 43 32 43 C43 43 45 32 43 23.6",
        layer: "tongue",
      },
      { d: "M32 24.4 C32.4 27 32.2 29 31.4 30.6", layer: "on-tongue" },
    ],
  },
]

/** The logo: wide open, gobsmacked. */
const LOGO = MOUTHS.findIndex((m) => m.name === "Gob")

/**
 * The talking order from the logo: open up, tongue out and about, a kiss,
 * close, then smile wider and wider back to open.
 */
const TALK = [
  "Gob",
  "Ooh",
  "Tongue out",
  "Raspberry",
  "Lick",
  "Kiss",
  "Flat",
  "Closed",
  "Gappy",
  "Teeth",
  "Grin",
  "Chatter",
].map((n) => MOUTHS.findIndex((m) => m.name === n))

export function MouthDoodle({
  index = LOGO,
  stroke = 1.5,
  className,
}: {
  index?: number
  /** Line width in pixels, the same at any size. */
  stroke?: number
  className?: string
}) {
  const id = React.useId()
  const { pieces } = MOUTHS[index]
  const tongues = pieces.filter((p) => p.layer === "tongue")
  const line = (p: Piece, i: number, behind?: boolean) => (
    <path
      key={i}
      d={p.d}
      strokeWidth={stroke}
      vectorEffect="non-scaling-stroke"
      mask={behind && tongues.length ? `url(#${id})` : undefined}
    />
  )
  return (
    <svg
      viewBox="0 0 64 44"
      aria-hidden
      className={cn("h-7 w-[2.6rem] overflow-visible", className)}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {tongues.length > 0 && (
        // Hides the lines a tongue sits in front of. Only strokes are drawn.
        <mask
          id={id}
          maskUnits="userSpaceOnUse"
          x="-8"
          y="-8"
          width="80"
          height="60"
        >
          <rect x="-8" y="-8" width="80" height="60" fill="white" />
          {tongues.map((p, i) => (
            <path
              key={i}
              d={p.d}
              fill="black"
              stroke="black"
              strokeWidth={0.4}
            />
          ))}
        </mask>
      )}
      {pieces.map((p, i) => line(p, i, !p.layer))}
    </svg>
  )
}

/** The mouths in talking order once started; the logo again once stopped. */
export function useTalk(talkingAtFirst = false) {
  const book = useFlipbook(TALK.length, talkingAtFirst)
  return { ...book, mouth: TALK[book.frame ?? 0] }
}

/** The logo talking without end: what's shown while a page loads. */
export function GobLoader({ className }: { className?: string }) {
  const { mouth } = useTalk(true)
  return (
    <span role="status" aria-label="Loading" className={className}>
      <MouthDoodle index={mouth} className="h-10 w-[3.6rem]" />
    </span>
  )
}
