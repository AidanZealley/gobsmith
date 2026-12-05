import { useState } from "react"
import { cn } from "cn"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, useMatchRoute, useNavigate } from "@tanstack/react-router"
import {
  Download,
  EllipsisVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  TextCursorInput,
  Trash2,
} from "lucide-react"
import {
  effectsApi,
  effectsQuery,
  useEffectChange,
  type Effect,
  type EffectSummary,
} from "@/api/effects"
import { audioSrc } from "@/api/types"
import { PlayerPlayButton, PlayerScrubber, useClip } from "@/components/player"
import { Monogram } from "@/components/shared"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { NameDialog } from "./voice-menu"

export function EffectsList() {
  const { data: effects } = useSuspenseQuery(effectsQuery)
  const [search, setSearch] = useState("")
  const shown = effects.filter((effect) =>
    effect.name.toLowerCase().includes(search.trim().toLowerCase())
  )
  return (
    <div className="@container flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">Effects</h1>
      <div className="flex justify-end">
        <Button nativeButton={false} render={<Link to="/effects/new" />}>
          <Plus /> Create effect
        </Button>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Search effects"
          placeholder="Search effects"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-10 bg-background pl-9"
        />
      </div>
      {shown.length ? (
        <ul className="grid grid-cols-1 gap-x-2 gap-y-1 @2xl:grid-cols-2 @4xl:grid-cols-3">
          {shown.map((effect) => (
            <EffectTile key={effect.id} effect={effect} />
          ))}
        </ul>
      ) : (
        <Empty className="py-16">
          <EmptyHeader>
            <EmptyTitle>
              {effects.length ? "No matching effects" : "No effects yet"}
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  )
}

function EffectTile({ effect }: { effect: EffectSummary }) {
  const clip = useClip(effect.clip ? audioSrc(effect.clip) : "")
  const [menu, setMenu] = useState(false)
  const shown = clip.playing || menu
  const label = `${clip.playing ? "Pause" : "Play"} ${effect.name}`

  return (
    <li
      className={cn(
        "group relative isolate flex items-center gap-4 rounded-3xl p-2 transition-colors hover:bg-muted/70",
        menu && "bg-muted/70",
        clip.playing &&
          "before:absolute before:inset-0 before:-z-10 before:animate-pulse before:rounded-3xl before:bg-muted"
      )}
    >
      <Link
        to={effect.clip ? "/effects/$effectId" : "/effects/$effectId/edit"}
        params={{ effectId: effect.id }}
        aria-label={`Open ${effect.name}`}
        className="absolute inset-0 rounded-3xl"
      />
      <div className="relative shrink-0">
        <Monogram voice={effect} className="size-11 rounded-xl text-sm" />
        {effect.clip && (
          <button
            type="button"
            aria-label={label}
            onClick={clip.toggle}
            className={cn(
              "absolute inset-0 z-10 grid place-items-center rounded-xl bg-black/10 transition-opacity max-md:hidden",
              shown
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            )}
          >
            <span className="grid size-8 place-items-center rounded-full bg-zinc-950 text-white shadow-md">
              {clip.playing ? (
                <Pause className="size-4" />
              ) : (
                <Play className="size-4 translate-x-px" />
              )}
            </span>
          </button>
        )}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate leading-6 font-semibold">{effect.name}</span>
        {!effect.clip && <Badge variant="secondary">Draft</Badge>}
      </div>
      <div
        className={cn(
          "relative z-10 flex items-center gap-1 transition-opacity",
          shown
            ? "md:opacity-100"
            : "md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100"
        )}
      >
        {effect.clip && (
          <Button
            size="icon"
            variant="ghost"
            className="rounded-full md:hidden"
            aria-label={label}
            onClick={clip.toggle}
          >
            {clip.playing ? <Pause /> : <Play />}
          </Button>
        )}
        <EffectMenu effect={effect} open={menu} onOpenChange={setMenu} />
      </div>
    </li>
  )
}

export function EffectPage({ effect }: { effect: Effect }) {
  const selected = effect.rounds.find((round) =>
    round.takes.some((take) => take.id === effect.clip)
  )
  if (!effect.clip || !selected) return null
  const player = (
    <EffectPlayer
      name={effect.name}
      src={audioSrc(effect.clip)}
      seconds={selected.seconds}
    />
  )
  return (
    <div className="flex flex-col gap-10 max-lg:pb-28">
      <div className="flex items-center justify-end gap-2">
        <Button
          variant="outline"
          nativeButton={false}
          render={
            <Link
              to="/effects/$effectId/edit"
              params={{ effectId: effect.id }}
            />
          }
        >
          <Pencil /> Edit
        </Button>
        <EffectMenu effect={effect} />
      </div>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-14 pb-24 lg:pb-32">
          <header className="flex items-center gap-5">
            <Monogram
              voice={effect}
              className="size-20 rounded-2xl text-2xl sm:size-24 sm:text-3xl"
            />
            <div className="min-w-0">
              <h1 className="text-4xl font-semibold tracking-tight break-words sm:text-5xl">
                {effect.name}
              </h1>
            </div>
          </header>
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium text-muted-foreground">
              Description
            </h2>
            <p className="text-2xl leading-snug font-medium tracking-tight sm:text-3xl">
              {selected.prompt}
            </p>
          </section>
        </div>
        <aside className="max-lg:hidden">
          <section
            aria-label="Effect player"
            className="sticky top-20 flex items-center gap-3 rounded-2xl border bg-background p-5"
          >
            {player}
          </section>
        </aside>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/80 backdrop-blur-lg md:left-(--sidebar-width) md:group-has-data-[state=collapsed]/sidebar-wrapper:left-(--sidebar-width-icon) lg:hidden">
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-3">
          {player}
        </div>
      </div>
    </div>
  )
}

function EffectPlayer({
  name,
  src,
  seconds,
}: {
  name: string
  src: string
  seconds: number
}) {
  const clip = useClip(src)
  return (
    <>
      <PlayerPlayButton src={src} name={name} onPlay={clip.toggle} />
      <PlayerScrubber
        src={src}
        seconds={seconds}
        onPlay={clip.toggle}
        className="min-w-0 flex-1"
      />
    </>
  )
}

export function EffectMenu({
  effect,
  open,
  onOpenChange,
}: {
  effect: EffectSummary
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null)
  const close = (open: boolean) => {
    if (!open) setDialog(null)
  }
  const rename = useEffectChange()
  const remove = useEffectChange<{ deleted: string }>()
  const navigate = useNavigate()
  const matchRoute = useMatchRoute()
  const onEffectPage = matchRoute({
    to: "/effects/$effectId",
    params: { effectId: effect.id },
    fuzzy: true,
  })
  return (
    <>
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`More for ${effect.name}`}
            />
          }
        >
          <EllipsisVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44 whitespace-nowrap">
          <DropdownMenuItem onClick={() => setDialog("rename")}>
            <TextCursorInput /> Rename
          </DropdownMenuItem>
          {effect.clip && (
            <DropdownMenuItem
              render={
                <a
                  href={audioSrc(effect.clip)}
                  download={`${effect.name.replaceAll("/", "-")}.wav`}
                />
              }
            >
              <Download /> Download WAV
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDialog("delete")}
          >
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NameDialog
        open={dialog === "rename"}
        onOpenChange={close}
        title="Rename effect"
        label="Effect name"
        initial={effect.name}
        action="Rename"
        pending={rename.isPending}
        onSave={(name) =>
          rename.mutate(() => effectsApi.patch(effect.id, { name }), {
            onSuccess: () => setDialog(null),
          })
        }
      />
      <Dialog open={dialog === "delete"} onOpenChange={close}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {effect.name}?</DialogTitle>
            <DialogDescription>
              This permanently deletes the effect and all its takes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(() => effectsApi.remove(effect.id), {
                  onSuccess: () => {
                    setDialog(null)
                    if (onEffectPage)
                      void navigate({ to: "/effects", replace: true })
                  },
                })
              }
            >
              Delete effect
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
