import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { Pencil, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { baseOf, referenceClipsOf, needsRecast, type Voice } from "@/api/types"
import { Monogram, RecastBadge, SourceBadge } from "@/components/shared"
import { count } from "@/lib/utils"
import { UseItDialog } from "./use-it"
import { useLine } from "./voice-kit"
import { MoodMenu, NewMoodDialog, VoiceMenu } from "./voice-menu"
import { PlayerBar, PlayerPanel } from "./voice-player"

/**
 * A voice's page, split 60:40. The left is the voice: who it is, how the
 * default voice is made (its prompt, or the recordings it's cloned from), then
 * the moods built from it. The right is the player: a card on wide screens, a
 * bar along the bottom on narrow ones.
 */
export function VoicePage({ voice }: { voice: Voice }) {
  const line = useLine(voice)
  const navigate = useNavigate()
  /** The editor, on one mood or the base voice. */
  const editor = (mood = "base") =>
    ({
      to: "/voices/$voiceId/edit",
      params: { voiceId: voice.id },
      search: { mood },
    }) as const
  // Add mood names it here, then opens the editor on it.
  const [naming, setNaming] = React.useState(false)
  const base = baseOf(voice)
  const moods = voice.moods.filter((m) => m.id !== "base")
  const recordingNames = [
    ...new Set(
      referenceClipsOf(base).flatMap(
        (id) =>
          voice.recordings.find((r) => r.sentences.some((s) => s.id === id))
            ?.name ?? []
      )
    ),
  ]

  return (
    <div className="flex flex-col gap-10 max-lg:pb-28">
      <div className="flex flex-row items-center justify-end gap-2">
        <div className="flex flex-row gap-2">
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link {...editor()} />}
          >
            <Pencil /> Edit
          </Button>
          <UseItDialog voice={voice} mood={base} />
          <VoiceMenu voice={voice} />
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
                  created {created(voice.created)}
                </span>
              </div>
            </div>
          </header>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium text-muted-foreground">
              Base voice
            </h2>
            {voice.kind === "recorded" ? (
              <>
                <p className="text-2xl leading-snug font-medium tracking-tight sm:text-3xl">
                  {base.text ? `“${base.text}”` : "No reference selected."}
                </p>
                {recordingNames.length > 0 && (
                  <dl className="flex flex-row flex-wrap gap-x-10 gap-y-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {recordingNames.length > 1 ? "Recordings" : "Recording"}
                      </dt>
                      <dd className="mt-0.5">{recordingNames.join(", ")}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Transcribed by
                      </dt>
                      <dd className="mt-0.5">Whisper</dd>
                    </div>
                  </dl>
                )}
              </>
            ) : (
              <p className="text-2xl leading-snug font-medium tracking-tight sm:text-3xl">
                {base.prompt}
              </p>
            )}
          </section>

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
                  {!m.clip && <Badge variant="secondary">Draft</Badge>}
                  <span className="ml-auto flex flex-row items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      nativeButton={false}
                      render={<Link {...editor(m.id)} />}
                    >
                      <Pencil /> Edit
                    </Button>
                    <MoodMenu voice={voice} mood={m} />
                  </span>
                </div>
                <p className="text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">
                  {!m.clip
                    ? "No clip chosen yet."
                    : voice.kind === "designed"
                      ? m.prompt
                      : `Recorded saying “${m.text}”`}
                </p>
              </div>
            ))}
            <Button
              variant="outline"
              size="lg"
              className="self-start px-6"
              onClick={() => setNaming(true)}
            >
              <Plus /> Add mood
            </Button>
            <NewMoodDialog
              voice={voice}
              open={naming}
              onOpenChange={setNaming}
              onCreated={(m) => void navigate(editor(m.id))}
            />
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

const created = (t: number) =>
  new Date(t * 1000).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  })
