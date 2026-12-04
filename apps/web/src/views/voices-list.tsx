import * as React from "react"
import { useSuspenseQuery } from "@tanstack/react-query"
import { getRouteApi, Link } from "@tanstack/react-router"
import {
  ArrowDownWideNarrow,
  Heart,
  Code2,
  ListFilter,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
} from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { baseOf, isPublished, type VoiceSummary as Voice } from "@/api/types"
import { voicesQuery } from "@/api/voices"
import { Badge } from "@/components/ui/badge"
import { useClip } from "@/components/player"
import { Monogram, SourceBadge } from "@/components/shared"
import { count } from "@/lib/utils"
import { UseItDialog } from "./use-it"
import { useVoicePreview } from "./voice-kit"
import { VoiceMenu } from "./voice-menu"

/**
 * The voice library's home: all voices or just favourites, a search with
 * filter and sort, and a tile per voice. A tile opens the voice's page;
 * hovering it shows play on the avatar and a menu to edit or use it. The
 * tab, filters and sort are the URL's (see routes/index.tsx), so they survive
 * going back; the search is just for now.
 */

const route = getRouteApi("/")
type Search = ReturnType<typeof route.useSearch>
type Kind = Search["kinds"][number]
type Sort = Search["sort"]

const SORTS: Record<
  Sort,
  { label: string; compare: (a: Voice, b: Voice) => number }
> = {
  // The server lists voices newest first, so "newest" is its own order.
  newest: { label: "Newest", compare: () => 0 },
  name: { label: "Name", compare: (a, b) => a.name.localeCompare(b.name) },
  moods: {
    label: "Most moods",
    compare: (a, b) => b.moods.length - a.moods.length,
  },
}

export function VoicesList() {
  const { data: voices } = useSuspenseQuery(voicesQuery)
  const { tab, kinds, sort } = route.useSearch()
  const [query, setQuery] = React.useState("")
  const navigate = route.useNavigate()
  // Refining the list replaces the entry: back leaves the library.
  const set = (patch: Partial<Search>) =>
    navigate({ search: (s) => ({ ...s, ...patch }), replace: true })

  const shown = voices
    .filter((v) => tab === "all" || v.favourite)
    .filter((v) => !kinds.length || kinds.includes(v.kind))
    .filter((v) => v.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort(SORTS[sort].compare)

  const toggleKind = (k: Kind, on: boolean) =>
    set({ kinds: on ? [...kinds, k] : kinds.filter((x) => x !== k) })

  return (
    // A container, so the grid fits the space beside the sidebar, not the window.
    <div className="@container flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">Voices</h1>

      <div className="flex flex-row items-center justify-between gap-3">
        <Tabs
          value={tab}
          onValueChange={(v) => set({ tab: v as Search["tab"] })}
        >
          <TabsList>
            <TabsTrigger value="all">All voices</TabsTrigger>
            <TabsTrigger value="favourites">Favourites</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button nativeButton={false} render={<Link to="/new" />}>
          <Plus /> Create voice
        </Button>
      </div>

      <div className="flex flex-row gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search voices"
            aria-label="Search voices"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 bg-background pl-9"
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                className="h-10 bg-background"
                aria-label="Filters"
              >
                <ListFilter />
                <span className="max-sm:hidden">Filters</span>
                {kinds.length > 0 && (
                  <span className="text-muted-foreground tabular-nums">
                    {kinds.length}
                  </span>
                )}
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel>Made by</DropdownMenuLabel>
            <DropdownMenuCheckboxItem
              checked={kinds.includes("designed")}
              onCheckedChange={(on) => toggleKind("designed", on)}
            >
              Designed
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={kinds.includes("recorded")}
              onCheckedChange={(on) => toggleKind("recorded", on)}
            >
              Recorded
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                size="icon"
                className="size-10 bg-background"
                aria-label={`Sort: ${SORTS[sort].label}`}
              >
                <ArrowDownWideNarrow />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={sort}
              onValueChange={(v) => set({ sort: v as Sort })}
            >
              {(Object.keys(SORTS) as Sort[]).map((s) => (
                <DropdownMenuRadioItem key={s} value={s}>
                  {SORTS[s].label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {shown.length > 0 ? (
        <ul className="grid grid-cols-1 gap-x-2 gap-y-1 @2xl:grid-cols-2 @4xl:grid-cols-3">
          {shown.map((v) => (
            <VoiceTile
              key={v.id}
              voice={v}
              badge={tab === "all" && !!v.favourite}
            />
          ))}
        </ul>
      ) : (
        <p className="py-16 text-center text-sm text-muted-foreground">
          {!voices.length
            ? "No voices yet. Create one to get started."
            : tab === "favourites" && !query && !kinds.length
              ? "No favourites yet. Add one from a voice's menu."
              : "No voices match."}
        </p>
      )}
    </div>
  )
}

/**
 * One voice. The whole tile links to its page (a draft's sends you on to
 * its editor); play (on the avatar) and the menu sit above that. On wide screens
 * they show on hover; on narrow ones they're always there, at the end of the
 * row.
 */
function VoiceTile({
  voice,
  badge,
}: {
  voice: Voice
  /** Mark it as a favourite, for lists that mix favourites with the rest. */
  badge: boolean
}) {
  const published = isPublished(voice)
  const base = baseOf(voice)
  const preview = useVoicePreview(voice)
  const clip = useClip(preview.srcFor(base))
  const playPreview = () => void preview.play(base)
  const previewLabel = preview.busy
    ? `Generating preview for ${voice.name}`
    : clip.playing
      ? `Pause ${voice.name}`
      : `Play ${voice.name}`
  const [menu, setMenu] = React.useState(false)
  const [using, setUsing] = React.useState(false)
  const moods = voice.moods.filter((m) => m.clip).length - 1
  const shown = preview.busy || clip.playing || menu

  return (
    <li
      className={cn(
        "group relative isolate flex flex-row items-center gap-4 rounded-3xl p-2 transition-colors hover:bg-muted/70",
        menu && "bg-muted/70",
        clip.playing &&
          "before:absolute before:inset-0 before:-z-10 before:animate-pulse before:rounded-3xl before:bg-muted"
      )}
    >
      <Link
        to="/voices/$voiceId"
        params={{ voiceId: voice.id }}
        aria-label={`Open ${voice.name}`}
        className="absolute inset-0 rounded-3xl"
      />

      <div className="relative shrink-0">
        {/* Smaller in a list narrower than 28rem (a phone): see VoicesList's container. */}
        <Monogram
          voice={voice}
          className="size-14 rounded-xl text-base @md:size-20 @md:rounded-2xl @md:text-xl"
        />
        {published && (
          <button
            type="button"
            onClick={playPreview}
            disabled={preview.busy}
            aria-label={previewLabel}
            className={cn(
              "absolute inset-0 z-10 grid place-items-center rounded-2xl bg-black/10 transition-opacity max-md:hidden",
              shown
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            )}
          >
            <span className="grid size-9 place-items-center rounded-full bg-zinc-950 text-white shadow-md">
              {preview.busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : clip.playing ? (
                <Pause className="size-4" />
              ) : (
                <Play className="size-4 translate-x-px" />
              )}
            </span>
          </button>
        )}
        {badge && (
          <span
            title="Favourite"
            className="absolute -top-1 -right-1 z-10 grid size-5 place-items-center rounded-full bg-foreground text-background ring-2 ring-background"
          >
            <Heart className="size-2.5 fill-current" />
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="max-w-full truncate leading-6 font-semibold">
          {voice.name}
        </span>
        <span className="text-sm text-muted-foreground @max-md:hidden">
          {!published
            ? "No clip chosen yet"
            : moods === 0
              ? "No voice moods"
              : count(moods, "voice mood")}
        </span>
        <span className="flex flex-row gap-1.5">
          <SourceBadge voice={voice} />
          {!published && <Badge variant="secondary">Draft</Badge>}
        </span>
        {preview.error && (
          <span role="status" className="text-sm text-destructive">
            {preview.error}
          </span>
        )}
      </div>

      <div
        className={cn(
          "relative z-10 flex flex-row items-center gap-1 transition-opacity",
          shown
            ? "md:opacity-100"
            : "md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100"
        )}
      >
        <Button
          size="icon"
          variant="ghost"
          className="rounded-full md:hidden"
          disabled={!published || preview.busy}
          onClick={playPreview}
          aria-label={previewLabel}
        >
          {preview.busy ? (
            <Loader2 className="animate-spin" />
          ) : clip.playing ? (
            <Pause />
          ) : (
            <Play />
          )}
        </Button>
        <VoiceMenu voice={voice} open={menu} onOpenChange={setMenu}>
          <DropdownMenuItem
            render={
              <Link to="/voices/$voiceId/edit" params={{ voiceId: voice.id }} />
            }
          >
            <Pencil /> Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!published}
            onClick={() => setUsing(true)}
          >
            <Code2 /> Use
          </DropdownMenuItem>
        </VoiceMenu>
      </div>

      {published && (
        <UseItDialog
          voice={voice}
          mood={base}
          open={using}
          onOpenChange={setUsing}
        />
      )}
    </li>
  )
}
