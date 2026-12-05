import { useRef, useState } from "react"
import { ArrowUp, Trash2, TriangleAlert } from "lucide-react"
import { cn } from "cn"
import {
  effectsApi,
  useEffectChange,
  type Effect,
  type EffectRound,
} from "@/api/effects"
import { audioSrc } from "@/api/types"
import { PlayButton, Waveform } from "@/components/player"
import { UseButton } from "@/components/shared"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { EditableName } from "@/components/editable-name"
import { EffectMenu } from "./effects-library"

export function EffectDesigner({
  effect,
  onCreated,
}: {
  effect?: Effect
  onCreated?: (id: string) => void
}) {
  const [name, setName] = useState("")
  const latest = effect?.rounds.at(-1)
  const [prompt, setPrompt] = useState(latest?.prompt ?? "")
  const [seconds, setSeconds] = useState(String(latest?.seconds ?? 3))
  const change = useEffectChange()
  const bottom = useRef<HTMLDivElement>(null)
  const duration = Number(seconds)
  const canSend =
    prompt.trim().length > 0 &&
    duration >= 1 &&
    duration <= 120 &&
    !change.isPending

  return (
    <div className="mx-auto -mb-6 flex min-h-[calc(100svh-5rem)] max-w-3xl flex-col md:-mb-10 md:min-h-[calc(100svh-6rem)]">
      <header className="mx-auto flex w-full max-w-2xl flex-row items-center gap-3">
        <EditableName
          label="Effect name"
          placeholder="Untitled effect"
          name={effect?.name ?? name}
          onSave={(value) =>
            effect
              ? change.mutate(() =>
                  effectsApi.patch(effect.id, { name: value })
                )
              : setName(value)
          }
        />
        {effect && <EffectMenu effect={effect} />}
      </header>
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-14 pt-10 pb-12">
        {!latest && (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyTitle>Describe a sound effect</EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
        {effect?.rounds.map((round) => (
          <Round key={round.id} effect={effect} round={round} />
        ))}
        <div ref={bottom} className="scroll-mb-44" />
      </div>
      <div className="sticky bottom-0 z-10 -mx-2 bg-linear-to-t from-background via-background/90 to-transparent px-2 pt-6 pb-4">
        <form
          className="mx-auto max-w-2xl"
          onSubmit={(event) => {
            event.preventDefault()
            if (!canSend) return
            change.mutate(
              () =>
                effectsApi.addRound({
                  effect: effect?.id,
                  name,
                  prompt,
                  seconds: duration,
                }),
              {
                onSuccess: (saved) => {
                  if (!effect) onCreated?.(saved.id)
                  else
                    requestAnimationFrame(() =>
                      bottom.current?.scrollIntoView({ block: "end" })
                    )
                },
              }
            )
          }}
        >
          <InputGroup className="rounded-[calc(var(--radius-md)+0.5rem)] bg-background shadow-lg dark:bg-background">
            <InputGroupTextarea
              aria-label="Sound description"
              placeholder="Describe the sound"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault()
                  if (canSend) event.currentTarget.form?.requestSubmit()
                }
              }}
              className="min-h-24 px-3.5 pt-3 text-base md:text-base"
            />
            <InputGroupAddon align="block-end" className="gap-2 px-2 pt-2">
              <label className="flex items-center gap-2 rounded-md border px-2 py-1 text-sm">
                Duration
                <input
                  aria-label="Duration in seconds"
                  type="number"
                  min={1}
                  max={120}
                  step="any"
                  required
                  value={seconds}
                  onChange={(event) => setSeconds(event.target.value)}
                  className="w-14 rounded-sm bg-background text-right tabular-nums focus-visible:outline-ring"
                />
                <span aria-hidden="true">s</span>
              </label>
              <InputGroupButton
                type="submit"
                size="icon-sm"
                variant="default"
                className="ml-auto rounded-md"
                aria-label="Generate takes"
                disabled={!canSend}
              >
                <ArrowUp />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
      </div>
    </div>
  )
}

function Round({ effect, round }: { effect: Effect; round: EffectRound }) {
  const change = useEffectChange()
  const pending = round.takes.some((take) => take.status === "pending")
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-row items-start gap-3">
        <Badge variant="outline" className="mt-0.5 bg-background tabular-nums">
          V{round.n}
        </Badge>
        <p className="min-w-0 flex-1 text-lg leading-snug text-pretty">
          {round.prompt}
        </p>
        <Badge variant="secondary" className="mt-0.5 tabular-nums">
          {round.seconds}s
        </Badge>
      </div>
      <Card className="gap-0 divide-y bg-background py-0">
        {round.takes.map((take) => {
          const active = take.id === effect.clip
          const src = audioSrc(take.id)
          return (
            <div
              key={take.id}
              className={cn(
                "flex h-14 items-center gap-3 px-4 text-sm first:rounded-t-xl last:rounded-b-xl",
                active && "bg-muted/60"
              )}
            >
              {take.status === "ready" ? (
                <>
                  <PlayButton src={src} />
                  <Waveform
                    src={src}
                    bars={72}
                    className="h-8 min-w-0 flex-1"
                  />
                  <UseButton
                    active={active}
                    mood={effect.name}
                    onUse={() => {
                      if (!change.isPending)
                        change.mutate(() =>
                          effectsApi.patch(effect.id, { clip: take.id })
                        )
                    }}
                  />
                </>
              ) : take.status === "pending" ? (
                <>
                  <Spinner />
                  <span className="flex-1 shimmer text-muted-foreground">
                    Generating take
                  </span>
                </>
              ) : (
                <>
                  <TriangleAlert className="size-4 text-muted-foreground" />
                  <span className="flex-1 text-muted-foreground">
                    This take didn't finish.
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={change.isPending}
                    onClick={() =>
                      change.mutate(() => effectsApi.retry(take.id))
                    }
                  >
                    Retry
                  </Button>
                </>
              )}
              {take.status !== "pending" && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove take ${take.n}`}
                  disabled={active || change.isPending}
                  onClick={() =>
                    change.mutate(() => effectsApi.removeTake(take.id))
                  }
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          )
        })}
      </Card>
      <Button
        variant="outline"
        size="sm"
        className="self-center bg-background"
        disabled={pending || change.isPending}
        onClick={() => change.mutate(() => effectsApi.moreTakes(round.id))}
      >
        Generate more
      </Button>
    </section>
  )
}
