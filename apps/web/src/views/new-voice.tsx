import { Link, type LinkProps } from "@tanstack/react-router"
import { cn } from "cn"
import {
  MIC_FRAMES,
  MicDoodle,
  SparkleDoodle,
  useFlipbook,
} from "@/components/doodles"
import { MouthDoodle, useTalk } from "@/components/mouths"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { CenteredPage } from "./app-shell"

/**
 * The two ways to make a voice, side by side in the middle of the page. With
 * room for only one column, each card becomes a short row instead: its
 * picture beside its words. That's decided by the cards' own width (a
 * container query), not the window's, since the sidebar takes some.
 */
export function NewVoice() {
  return (
    <CenteredPage>
      <div className="@container/ways w-full max-w-4xl">
        <div className="mx-auto grid max-w-xl gap-4 @2xl/ways:max-w-none @2xl/ways:grid-cols-2">
          <DesignCard />
          <RecordCard />
        </div>
      </div>
    </CenteredPage>
  )
}

/** Describe a voice into being. Its mouth talks while you hover. */
function DesignCard() {
  const talk = useTalk()
  return (
    <Way
      title="Design a voice"
      description="Describe a person or a character in words, then tweak it until it sounds right."
      to="/new/designed"
      action="Start designing"
      onPointerEnter={talk.start}
      onPointerLeave={talk.stop}
    >
      <PromptChips />
      <Stage>
        <Disc>
          <MouthDoodle index={talk.mouth} className="h-auto w-[45%]" />
          <SparkleDoodle className="absolute top-[20%] right-[18%] size-[10%]" />
          <SparkleDoodle className="absolute bottom-[22%] left-[20%] size-[7%]" />
        </Disc>
      </Stage>
    </Way>
  )
}

/**
 * Clone someone from recordings: how much it needs, as a dial. Its mic
 * gives off sound while you hover.
 */
function RecordCard() {
  const sound = useFlipbook(MIC_FRAMES)
  return (
    <Way
      title="Clone a recording"
      description="Upload audio of one person, or read a script into your mic. Then choose the clips that sound most like them."
      note="Min 5 sec · Best 1 min"
      to="/new/recorded"
      action="Start recording"
      onPointerEnter={sound.start}
      onPointerLeave={sound.stop}
    >
      <Stage>
        <Dial />
        <Disc>
          <MicDoodle frame={sound.frame} className="h-auto w-[34%]" />
        </Disc>
      </Stage>
      <Amount className="bottom-4 left-[12%]" label="Min" value="5 sec" />
      <Amount className="right-[12%] bottom-4" label="Best" value="1 min" />
    </Way>
  )
}

/**
 * A card for one way: what it is, a picture of it, and a way in. Tall in two
 * columns, with the picture between the words and the button. In one, it's
 * short: the picture is just its disc, small above the words, and its extras
 * (chips, dial, labels) give way to the short `note`.
 */
function Way({
  title,
  description,
  note,
  to,
  action,
  children,
  ...props
}: {
  title: string
  description: string
  /** What the tall picture's labels say, for the short card. */
  note?: string
  to: LinkProps["to"]
  action: string
  /** The picture: a `Stage`, and any extras behind or around it. */
  children: React.ReactNode
} & Omit<React.ComponentProps<typeof Card>, "children">) {
  return (
    <Card
      className={cn(
        "group grid gap-5 rounded-3xl p-(--pad) [--pad:--spacing(6)] [grid-template-areas:'pic'_'text'_'btn']",
        "@2xl/ways:grid-rows-[auto_1fr_auto] @2xl/ways:gap-6 @2xl/ways:[--pad:--spacing(8)] @2xl/ways:[grid-template-areas:'text'_'pic'_'btn']"
      )}
      {...props}
    >
      <div className="flex flex-col gap-1.5 [grid-area:text] @2xl/ways:gap-3">
        <h2 className="text-lg font-medium @2xl/ways:text-xl">{title}</h2>
        <p className="text-sm text-muted-foreground @2xl/ways:text-base">
          {description}
        </p>
        {note && <p className="text-sm font-medium @2xl/ways:hidden">{note}</p>}
      </div>
      <div className="relative grid size-20 place-items-center [grid-area:pic] @2xl/ways:-mx-(--pad) @2xl/ways:h-64 @2xl/ways:w-auto @2xl/ways:overflow-hidden">
        {children}
      </div>
      <Button
        size="lg"
        className="h-11 w-full rounded-xl text-base [grid-area:btn] @2xl/ways:h-12"
        nativeButton={false}
        render={<Link to={to} />}
      >
        {action}
      </Button>
    </Card>
  )
}

/** The square middle of a picture, which everything in it scales with. */
function Stage({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative grid aspect-square h-full place-items-center @2xl/ways:h-60">
      {children}
    </div>
  )
}

/** The round middle of a card's picture. */
function Disc({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative z-10 grid size-full place-items-center rounded-full bg-background shadow-lg ring-1 ring-foreground/10 transition-transform duration-300 group-hover:scale-105 @2xl/ways:size-[66%]">
      {children}
    </div>
  )
}

/** Voices you could ask for, as rows of chips that fade into the card. */
const EXAMPLES = [
  ["Gravelly sea captain", "Sleepy librarian", "Nervous wizard"],
  ["Cheerful baker", "Late-night radio host", "Grumpy troll"],
  ["Breathless sports commentator", "Tiny robot", "Old storyteller"],
  ["Posh butler", "Excitable kid", "Calm pilot", "Swamp witch"],
]

function PromptChips() {
  return (
    <div className="absolute inset-0 hidden flex-col items-center justify-center gap-2.5 mask-[radial-gradient(ellipse_at_center,black_35%,transparent_72%)] @2xl/ways:flex">
      {EXAMPLES.map((row, i) => (
        <div
          key={i}
          className="flex flex-row gap-2.5 whitespace-nowrap"
          style={{ transform: `translateX(${i % 2 ? 2.5 : -2.5}rem)` }}
        >
          {row.map((label) => (
            <span
              key={label}
              className="rounded-full bg-muted px-4 py-2 text-sm text-muted-foreground"
            >
              {label}
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

/**
 * A dotted arc around the disc, three quarters of a circle open at the
 * bottom: from the least audio (left) to the best amount (right).
 */
const DOTS = Array.from({ length: 31 }, (_, i) => {
  const a = ((-135 + i * 9) * Math.PI) / 180
  return { x: 92 * Math.sin(a), y: -92 * Math.cos(a) }
})

function Dial() {
  return (
    <svg
      viewBox="-100 -100 200 200"
      aria-hidden
      className="absolute inset-0 hidden text-muted-foreground/50 @2xl/ways:block"
    >
      {DOTS.map(({ x, y }, i) => (
        <circle key={i} cx={x} cy={y} r="2.2" fill="currentColor" />
      ))}
    </svg>
  )
}

function Amount({
  label,
  value,
  className,
}: {
  label: string
  value: string
  className?: string
}) {
  return (
    <div
      className={cn(
        "absolute hidden flex-col items-center @2xl/ways:flex",
        className
      )}
    >
      <span className="font-medium">{label}</span>
      <span className="text-sm text-muted-foreground">{value}</span>
    </div>
  )
}
