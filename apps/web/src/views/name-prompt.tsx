import * as React from "react"
import { Check } from "lucide-react"
import { isPublished, type Voice } from "@/api/types"
import { api, useChange } from "@/api/voices"
import { MouthDoodle } from "@/components/mouths"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { UNTITLED } from "./forge"

/**
 * Asking for a name when an untitled voice gets its first clip. The editors
 * show the prompt as a reply under the round or recording that clip came
 * from, so it's where you just clicked, however far the name field at the
 * top has scrolled away. Only a voice that goes live while you're on the
 * page is asked: opening one that's already live and untitled doesn't nag.
 */
export function useNamePrompt(voice: Voice | undefined) {
  const [draftAtFirst] = React.useState(() => !voice || !isPublished(voice))
  /** Whether to show the prompt after the part holding the voice's clip. */
  return !!voice && draftAtFirst && isPublished(voice)
}

/**
 * The reply itself: a suggested name, selected so typing replaces it, and
 * other suggestions. Once answered it says what it did, until you leave.
 */
export function NamePrompt({
  voice,
  suggestions,
}: {
  voice: Voice
  /** Best first; can be empty. */
  suggestions: string[]
}) {
  const change = useChange()
  const [answer, setAnswer] = React.useState<"named" | "skipped" | null>(null)
  const [value, setValue] = React.useState(suggestions[0] ?? "")
  const input = React.useRef<HTMLInputElement>(null)
  const asking = answer === null && voice.name === UNTITLED

  React.useEffect(() => {
    if (!asking) return
    input.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    input.current?.focus({ preventScroll: true })
    input.current?.select()
    // Only when it first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (answer === "named")
    return (
      <p className="-mt-8 flex flex-row items-center gap-2 text-sm text-muted-foreground">
        <Check className="size-4" /> Named it {voice.name}. Rename it any time
        at the top.
      </p>
    )
  if (!asking) return null

  const save = (name: string) =>
    name.trim() &&
    change.mutate(() => api.patchVoice(voice.id, { name: name.trim() }), {
      onSuccess: () => setAnswer("named"),
    })

  return (
    <div className="-mt-6 flex flex-row gap-3">
      <div className="grid size-9 shrink-0 place-items-center rounded-full bg-background ring-1 ring-foreground/10">
        <MouthDoodle className="h-4 w-6" />
      </div>
      <Card className="flex-1 gap-3 rounded-2xl rounded-tl-sm p-4">
        <p className="text-base">
          That's its first clip. What should we call this voice?
        </p>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            save(value)
          }}
        >
          <div className="flex flex-row gap-2">
            <Input
              ref={input}
              value={value}
              placeholder="Name this voice"
              aria-label="Voice name"
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setAnswer("skipped")}
              className="h-10 flex-1 bg-background"
            />
            <Button
              type="submit"
              className="h-10"
              disabled={!value.trim() || change.isPending}
            >
              Name it
            </Button>
          </div>
          <div className="flex flex-row flex-wrap items-center gap-1.5">
            {suggestions.slice(1).map((s) => (
              <Button
                key={s}
                type="button"
                variant="outline"
                size="xs"
                className="rounded-full bg-background"
                onClick={() => {
                  setValue(s)
                  input.current?.focus()
                }}
              >
                {s}
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="ml-auto text-muted-foreground"
              onClick={() => setAnswer("skipped")}
            >
              Keep {UNTITLED.toLowerCase()}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

const capitalise = (s: string) => s[0].toUpperCase() + s.slice(1)
const distinct = (names: (string | undefined | false)[]) => [
  ...new Set(names.filter((n): n is string => !!n).map(capitalise)),
]

/**
 * Names for a designed voice, from its prompt: who it sounds like (with its
 * texture), else how a typed description starts ("A gravelly old sea
 * captain who…"). Trait phrases about pitch, gender and so on aren't names.
 */
export function namesFromPrompt(prompt: string) {
  const who = prompt.match(/sounds like (?:an? )?([^,.;]+)/i)?.[1].trim()
  const timbre = prompt.match(/(\w+) timbre/i)?.[1]
  const opening = prompt
    .split(/[,.;]|\s(?:who|with|that)\s/i)[0]
    .replace(/^(?:an?|the)\s+/i, "")
    .trim()
  const describes =
    opening.split(/\s+/).length <= 4 &&
    !/voice|pitch|timbre|speaks|year|^(?:male|female|gender)/i.test(opening)
  return distinct([
    timbre && who && `${timbre} ${who}`,
    who,
    describes && opening,
  ])
}

/** A name for a recorded voice, from a recording's file name, if it has one. */
export function namesFromRecording(name: string) {
  const words = name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .trim()
  return distinct([
    !/^recording\b/i.test(words) && /[a-z]/i.test(words) && words,
  ])
}
