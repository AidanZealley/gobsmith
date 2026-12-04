import * as React from "react"
import {
  ArrowUp,
  ChevronsUpDown,
  Pin,
  Plus,
  ScrollText,
  Thermometer,
  TriangleAlert,
  X,
} from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Slider } from "@/components/ui/slider"
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { baseOf, needsRecast, type Take, type Voice } from "@/api/types"
import {
  MAX_LENGTH,
  SOFT_LIMIT,
  add,
  textWarnings,
  TRAITS,
  type Trait,
} from "@/lib/phrases"
import { Monogram } from "@/components/shared"

/** What the next round will be made from. The forge page owns it. */
export type Draft = {
  text: string
  /** The take whose seed the next round keeps, if one was loaded. */
  from: Take | null
  line: string
  temperature: number
}

/** The server's, and what the model was tuned with. */
export const DEFAULT_TEMPERATURE = 0.9

/**
 * The composer: which mood you're working on, trait chips that write into the
 * prompt, the prompt itself, and the line the takes will say.
 */
export function Composer({
  voice,
  moodId,
  onMood,
  onNewMood,
  draft,
  onDraft,
  onSend,
  sending,
  textarea,
}: {
  voice: Voice
  moodId: string
  onMood: (id: string) => void
  onNewMood: () => void
  draft: Draft
  onDraft: (d: Draft) => void
  onSend: () => void
  /** A send is on its way to the server. */
  sending: boolean
  textarea: React.Ref<HTMLTextAreaElement>
}) {
  const set = (patch: Partial<Draft>) => onDraft({ ...draft, ...patch })
  const warnings = textWarnings(draft.text)
  const canSend = draft.text.trim().length > 0 && !sending

  return (
    <InputGroup className="rounded-[calc(var(--radius-md)+0.5rem)] bg-background shadow-lg dark:bg-background">
      <InputGroupAddon align="block-start" className="border-b px-2">
        <MoodPicker
          voice={voice}
          moodId={moodId}
          onMood={onMood}
          onNewMood={onNewMood}
        />
        {draft.from && (
          <Tooltip>
            <TooltipTrigger
              render={
                <InputGroupButton
                  size="sm"
                  variant="outline"
                  className="ml-auto"
                  onClick={() => set({ from: null })}
                />
              }
            >
              <Pin /> Seed {draft.from.seed}{" "}
              <X className="text-muted-foreground" />
            </TooltipTrigger>
            <TooltipContent>
              With the same prompt, this seed makes the same take again. Change
              the prompt and it stays close to that take. Click to unpin.
            </TooltipContent>
          </Tooltip>
        )}
      </InputGroupAddon>

      <InputGroupAddon
        align="block-start"
        className="gap-1.5 overflow-x-auto border-b bg-muted/50 px-2 py-2 [.border-b]:pb-2"
      >
        {TRAITS.map((t) => (
          <TraitChip
            key={t.id}
            trait={t}
            text={draft.text}
            onText={(text) => set({ text })}
          />
        ))}
      </InputGroupAddon>

      <InputGroupTextarea
        ref={textarea}
        aria-label="Prompt"
        value={draft.text}
        maxLength={MAX_LENGTH}
        onChange={(e) => set({ text: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            if (canSend) onSend()
          }
        }}
        placeholder={
          moodId === "base"
            ? "Describe a voice, or pick traits above"
            : "Describe this mood"
        }
        className="min-h-24 px-3.5 pt-3 text-base md:text-base"
      />

      {warnings.length > 0 && (
        <InputGroupAddon align="block-end" className="pb-0">
          {warnings.map((w) => (
            <p
              key={w}
              className="flex gap-2 text-xs font-normal text-amber-700 dark:text-amber-300"
            >
              <TriangleAlert className="size-3.5 shrink-0 translate-y-px" />
              {w}
            </p>
          ))}
        </InputGroupAddon>
      )}

      <InputGroupAddon align="block-end" className="gap-2 px-2 pt-2">
        <ScriptButton line={draft.line} onLine={(line) => set({ line })} />
        <TemperatureButton
          value={draft.temperature}
          onValue={(temperature) => set({ temperature })}
        />
        <Counter length={draft.text.length} />
        <InputGroupButton
          size="icon-sm"
          variant="default"
          className="rounded-md"
          aria-label="Generate takes"
          disabled={!canSend}
          onClick={onSend}
        >
          <ArrowUp />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}

/** Which of the voice's moods the composer is working on, or a new one. */
export function MoodPicker({
  voice,
  moodId,
  onMood,
  onNewMood,
}: {
  voice: Voice
  moodId: string
  onMood: (id: string) => void
  onNewMood: () => void
}) {
  const mood = voice.moods.find((m) => m.id === moodId)!
  const draftVoice = !baseOf(voice).clip
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <InputGroupButton
            size="sm"
            variant="outline"
            className="max-w-64 rounded-md text-foreground"
          />
        }
      >
        <Monogram voice={voice} className="size-5 rounded-[5px] text-[9px]" />
        <span className="truncate">
          {voice.name || "New voice"} · {mood.name}
        </span>
        <ChevronsUpDown className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuRadioGroup
          value={moodId}
          onValueChange={(v) => onMood(v as string)}
        >
          {voice.moods.map((m) => (
            <DropdownMenuRadioItem key={m.id} value={m.id} closeOnClick>
              {m.name}
              {!m.clip && (
                <span className="text-muted-foreground">· draft</span>
              )}
              {needsRecast(voice, m) && (
                <span className="text-muted-foreground">· needs recast</span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={draftVoice} onClick={onNewMood}>
          <Plus /> New mood
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** One trait: a chip opening its picks. A click adds the pick to the prompt. */
function TraitChip({
  trait,
  text,
  onText,
}: {
  trait: Trait
  text: string
  onText: (text: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const groups = [...new Set(trait.picks.map((p) => p.group ?? ""))].map(
    (g) => [g, trait.picks.filter((p) => (p.group ?? "") === g)] as const
  )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            size="sm"
            variant="outline"
            className="bg-background text-foreground"
          />
        }
      >
        {trait.label}
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-80 gap-3">
        <PopoverHeader>
          <PopoverTitle>{trait.label}</PopoverTitle>
          <PopoverDescription className="text-xs">
            {trait.note}
          </PopoverDescription>
        </PopoverHeader>
        <div className="-mx-1 flex max-h-72 flex-col gap-3 overflow-y-auto px-1">
          {groups.map(([group, picks]) => (
            <div key={group} className="flex flex-col gap-1.5">
              {group && (
                <span className="text-xs text-muted-foreground">{group}</span>
              )}
              <div className="flex flex-wrap gap-1.5">
                {picks.map((p) => (
                  <Button
                    key={p.label}
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      onText(add(text, trait, p))
                      setOpen(false)
                    }}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** The line the takes say. */
function ScriptButton({
  line,
  onLine,
}: {
  line: string
  onLine: (line: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [value, setValue] = React.useState(line)
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) setValue(line)
      }}
    >
      <PopoverTrigger
        render={
          <InputGroupButton
            size="sm"
            variant="outline"
            className="text-foreground"
          />
        }
      >
        <ScrollText /> Script
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-96 gap-3">
        <PopoverHeader>
          <PopoverTitle>What the takes say</PopoverTitle>
        </PopoverHeader>
        <Textarea
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-h-24"
        />
        <Button
          size="sm"
          className="self-end"
          onClick={() => {
            onLine(value.trim() || line)
            setOpen(false)
          }}
        >
          Save
        </Button>
      </PopoverContent>
    </Popover>
  )
}

/** How freely the model samples the next round's takes. */
function TemperatureButton({
  value,
  onValue,
}: {
  value: number
  onValue: (value: number) => void
}) {
  const changed = value !== DEFAULT_TEMPERATURE
  return (
    <Popover>
      <PopoverTrigger
        render={
          <InputGroupButton
            size="sm"
            variant={changed ? "secondary" : "outline"}
            className="text-foreground tabular-nums"
            aria-label={`Temperature ${value}`}
          />
        }
      >
        <Thermometer /> {value.toFixed(2)}
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-80 gap-4">
        <PopoverHeader>
          <PopoverTitle>Temperature</PopoverTitle>
          <PopoverDescription className="text-xs">
            Lower keeps takes steady and alike. Higher makes them more varied
            and expressive, and more likely to slip. With a pinned seed, it sets
            how far a take strays from the one it came from.
          </PopoverDescription>
        </PopoverHeader>
        <div className="flex flex-row items-center gap-3">
          <Slider
            aria-label="Temperature"
            min={0.3}
            max={1.5}
            step={0.05}
            value={[value]}
            // Steps of 0.05 drift in floating point (0.8500000000000001).
            onValueChange={(v) =>
              onValue(Math.round((Array.isArray(v) ? v[0] : v) * 100) / 100)
            }
            className="flex-1"
          />
          <span className="w-9 text-right text-sm tabular-nums">
            {value.toFixed(2)}
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="self-end"
          disabled={!changed}
          onClick={() => onValue(DEFAULT_TEMPERATURE)}
        >
          Reset to {DEFAULT_TEMPERATURE}
        </Button>
      </PopoverContent>
    </Popover>
  )
}

/** Prompt length against the soft limit, as a ring and a count. */
function Counter({ length }: { length: number }) {
  const over = length > SOFT_LIMIT
  const r = 6.5
  const c = 2 * Math.PI * r
  const filled = Math.min(length / SOFT_LIMIT, 1)
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "ml-auto flex items-center gap-2 text-xs font-normal tabular-nums",
              over && "text-amber-700 dark:text-amber-300"
            )}
          />
        }
      >
        <svg viewBox="0 0 16 16" className="size-4 -rotate-90">
          <circle
            cx="8"
            cy="8"
            r={r}
            fill="none"
            strokeWidth="2"
            className="stroke-border"
          />
          <circle
            cx="8"
            cy="8"
            r={r}
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={`${filled * c} ${c}`}
            className={over ? "stroke-current" : "stroke-muted-foreground"}
          />
        </svg>
        {length} / {SOFT_LIMIT}
      </TooltipTrigger>
      <TooltipContent>
        {over
          ? "Long prompts were less specific than short tag lists in tests."
          : `Up to ${SOFT_LIMIT} characters keeps prompts specific.`}
      </TooltipContent>
    </Tooltip>
  )
}
