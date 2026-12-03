import { ArrowLeft, Pencil, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { needsRecast, type Voice } from "@/mock/data"
import { Monogram, RecastBadge, SourceBadge } from "@/mock/shared"
import { UseItDialog } from "./use-it"
import { recipe, useLine } from "./voice-kit"
import { PlayerBar, PlayerPanel } from "./voice-player"

/**
 * A voice's page, split 60:40. The left is the voice: who it is, how the
 * default voice is made (its prompt, or the recordings it's cloned from), then
 * the moods built from it. The right is the player: a card on wide screens, a
 * bar along the bottom on narrow ones.
 */
export function VoicePage({
  voice,
  back,
  edit,
  addMood,
}: {
  voice: Voice
  back: () => void
  /** Open the editor, on one mood or the base voice. */
  edit: (moodId?: string) => void
  /** Add a mood in the voice's editor. */
  addMood: () => void
}) {
  const line = useLine(voice)
  const r = recipe(voice)
  const moods = voice.moods.slice(1)

  return (
    <div className="flex flex-col gap-10 max-lg:pb-28">
      <div className="flex flex-row items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={back}>
          <ArrowLeft /> Voices
        </Button>
        <div className="flex flex-row gap-2">
          <Button variant="outline" onClick={() => edit()}>
            <Pencil /> Edit
          </Button>
          <UseItDialog voice={voice} mood={voice.moods[0]} />
        </div>
      </div>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-14 pb-24 lg:pb-32">
          <header className="flex flex-row items-center gap-5">
            <Monogram
              voice={voice}
              className="size-20 rounded-2xl text-2xl sm:size-24 sm:text-3xl"
            />
            <div className="min-w-0">
              <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
                {voice.name}
              </h1>
              <div className="mt-2.5 flex flex-row flex-wrap items-center gap-2">
                <SourceBadge voice={voice} />
                <span className="text-sm text-muted-foreground">
                  created {voice.createdAt}
                </span>
              </div>
            </div>
          </header>

          {r.kind === "recorded" ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                Base voice
              </h2>
              {r.recordings.map((rec) => (
                <div key={rec.file} className="flex flex-col gap-3">
                  <p className="text-2xl leading-snug font-medium tracking-tight sm:text-3xl">
                    “{rec.transcript}”
                  </p>
                  <dl className="flex flex-row flex-wrap gap-x-10 gap-y-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Recording
                      </dt>
                      <dd className="mt-0.5">{rec.file}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Transcribed by
                      </dt>
                      <dd className="mt-0.5">Whisper</dd>
                    </div>
                  </dl>
                </div>
              ))}
            </section>
          ) : (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                Base voice
              </h2>
              <p className="text-2xl leading-snug font-medium tracking-tight sm:text-3xl">
                {r.text}
              </p>
            </section>
          )}

          <section className="flex flex-col gap-8">
            <h2 className="text-sm font-medium text-muted-foreground">
              {moods.length === 0
                ? "No moods yet"
                : count(moods.length, "mood")}
            </h2>
            {moods.map((m) => (
              <div key={m.id} className="flex flex-col gap-2">
                <div className="flex flex-row flex-wrap items-center gap-3">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {m.name}
                  </h3>
                  {needsRecast(voice, m) && <RecastBadge />}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    onClick={() => edit(m.id)}
                  >
                    <Pencil /> Edit
                  </Button>
                </div>
                {m.prompt ? (
                  <p className="text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">
                    {m.prompt}
                  </p>
                ) : (
                  <p className="text-lg leading-relaxed text-muted-foreground sm:text-xl">
                    Recorded saying “{m.transcript}”
                  </p>
                )}
              </div>
            ))}
            <Button
              variant="outline"
              size="lg"
              className="self-start px-6"
              onClick={addMood}
            >
              <Plus /> Add mood
            </Button>
          </section>
        </div>

        <aside className="max-lg:hidden">
          <div className="sticky top-20">
            <PlayerPanel line={line} />
          </div>
        </aside>
      </div>

      <PlayerBar line={line} />
    </div>
  )
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`
