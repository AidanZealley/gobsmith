/**
 * The page background: tiny pen wiggles, scattered at random-looking
 * angles, across the top of the window. The tile is an SVG used as a mask over a faint theme colour,
 * so it follows light and dark mode.
 */

/** One wiggle, centred on (10, 10). */
const WIGGLE = "M7 10.6 C8 8.2 9.2 8.2 10 10 C10.8 11.8 12 11.8 13 9.4"

/**
 * A 6×6 tile of wiggles, each with its own angle, mirroring, nudge and size.
 * It repeats, but at 120px the repeat is hard to spot. A fixed seed keeps the
 * same pattern on every load.
 */
const CELL = 20
const GRID = 6
const TILE = CELL * GRID

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

const next = random(7)
const marks = Array.from({ length: GRID * GRID }, (_, i) => {
  const x = (i % GRID) * CELL + (next() - 0.5) * 5
  const y = Math.floor(i / GRID) * CELL + (next() - 0.5) * 5
  const angle = Math.round(next() * 360)
  const size = 0.8 + next() * 0.35
  const mirror = next() < 0.5 ? "translate(20 0) scale(-1 1)" : ""
  return `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle} 10 10) translate(10 10) scale(${size.toFixed(2)}) translate(-10 -10) ${mirror}" d="${WIGGLE}" fill="none" stroke="black" stroke-width="${(1 / size).toFixed(2)}" stroke-linecap="round"/>`
}).join("")

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}">${marks}</svg>`
const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`

/**
 * The page's wiggles: across the top of the window, fading out below, and
 * fixed in place while the page scrolls under them. Behind everything in its
 * stacking context, so the container should be `isolate`.
 */
export function Backdrop() {
  const tile = `${TILE}px ${TILE}px`
  const fade =
    "linear-gradient(to bottom, black 0, black 60px, transparent 340px)"
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 bg-foreground/8"
      style={{
        maskImage: `${url}, ${fade}`,
        WebkitMaskImage: `${url}, ${fade}`,
        maskSize: `${tile}, 100% 100%`,
        WebkitMaskSize: `${tile}, 100% 100%`,
        maskRepeat: "repeat, no-repeat",
        WebkitMaskRepeat: "repeat, no-repeat",
        maskComposite: "intersect",
        WebkitMaskComposite: "source-in",
      }}
    />
  )
}
