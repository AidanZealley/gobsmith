import * as React from "react"
import { Check, Code2, Copy } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockLine,
} from "@/components/ui/code-block"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useHighlightedCode } from "@/hooks/use-highlighted-code"
import { useIsMobile } from "@/hooks/use-mobile"
import type { Mood, Voice } from "@/mock/data"
import { PRESSED } from "@/mock/shared"
import { moodLabel } from "./voice-kit"

/**
 * How an app uses a voice through lipservice: pick the mood and options, and
 * copy a snippet. A dialog on wide screens and a drawer on phones, as in
 * shadcn's responsive dialog pattern.
 */
export function UseItDialog({
  voice,
  mood,
  open,
  onOpenChange,
}: {
  voice: Voice
  mood: Mood
  /** Controlled from elsewhere, such as a menu item; there's no trigger button then. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const mobile = useIsMobile()
  // Own the open state unless a caller does, so it survives switching between dialog and drawer.
  const [ownOpen, setOwnOpen] = React.useState(false)
  const controlled = open !== undefined
  const isOpen = controlled ? open : ownOpen
  const setOpen = onOpenChange ?? setOwnOpen
  const trigger = (
    <Button variant="outline">
      <Code2 /> Use
    </Button>
  )
  const title = `Use ${voice.name}`
  const description = "Apps ask lipservice for the voice by name."

  if (!mobile)
    return (
      <Dialog open={isOpen} onOpenChange={setOpen}>
        {!controlled && <DialogTrigger render={trigger} />}
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <UsePanel voice={voice} initialMood={mood} />
        </DialogContent>
      </Dialog>
    )

  return (
    <Drawer open={isOpen} onOpenChange={setOpen}>
      {!controlled && <DrawerTrigger render={trigger} />}
      <DrawerContent>
        <DrawerHeader className="text-left">
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>{description}</DrawerDescription>
        </DrawerHeader>
        <div className="min-h-0 overflow-y-auto px-4 pt-4 pb-2">
          <UsePanel voice={voice} initialMood={mood} />
        </div>
        <DrawerFooter className="pt-2">
          <DrawerClose render={<Button variant="outline">Done</Button>} />
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}

/** The name an app asks lipservice for. */
const voiceName = (voice: Voice, mood: Mood) =>
  mood.id === "base" ? voice.id : `${voice.id}/${mood.id}`

type Format = "mp3" | "wav" | "pcm"
const LANGS = {
  curl: { label: "curl", highlight: "bash" },
  js: { label: "JavaScript", highlight: "javascript" },
  python: { label: "Python", highlight: "python" },
}
type Lang = keyof typeof LANGS

function UsePanel({ voice, initialMood }: { voice: Voice; initialMood: Mood }) {
  const [moodId, setMoodId] = React.useState(initialMood.id)
  const [format, setFormat] = React.useState<Format>("mp3")
  const [speed, setSpeed] = React.useState(1)
  const [input, setInput] = React.useState("Hello there.")
  const [lang, setLang] = React.useState<Lang>("curl")
  const mood = voice.moods.find((m) => m.id === moodId) ?? voice.moods[0]
  const options = { voice: voiceName(voice, mood), input, format, speed }
  const moods = voice.moods.map((m) => ({ value: m.id, label: moodLabel(m) }))

  return (
    <div className="@container flex flex-col gap-6">
      {/* Three equal settings: one row when there's room, two over one, then stacked. */}
      <div className="grid grid-cols-1 items-start gap-4 @md:grid-cols-2 @2xl:grid-cols-3">
        <Field>
          <FieldLabel htmlFor="use-mood">Mood</FieldLabel>
          <Select
            items={moods}
            value={mood.id}
            onValueChange={(v) => v && setMoodId(v)}
          >
            <SelectTrigger id="use-mood" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {moods.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel>Format</FieldLabel>
          <ButtonGroup aria-label="Format" className="w-full">
            {(["mp3", "wav", "pcm"] as const).map((f) => (
              <Button
                key={f}
                variant="outline"
                aria-pressed={format === f}
                onClick={() => setFormat(f)}
                className={cn("flex-1", PRESSED)}
              >
                {f}
              </Button>
            ))}
          </ButtonGroup>
        </Field>
        <Field className="@md:col-span-2 @2xl:col-span-1">
          <div className="flex items-baseline justify-between">
            <FieldLabel>Speed</FieldLabel>
            <span className="text-sm text-muted-foreground tabular-nums">
              {speed.toFixed(2)}×
            </span>
          </div>
          <Slider
            aria-label="Speed"
            className="mt-3"
            min={0.5}
            max={2}
            step={0.05}
            value={[speed]}
            onValueChange={(v) => setSpeed((v as number[])[0])}
          />
        </Field>
      </div>

      <Field>
        <FieldLabel htmlFor="use-input">Text</FieldLabel>
        <Input
          id="use-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="bg-background"
        />
      </Field>

      <SnippetTabs
        lang={lang}
        setLang={setLang}
        codeFor={(l) => snippet(l, options)}
      />

      <p className="text-sm text-muted-foreground">
        pcm is raw 24 kHz audio, the best choice for playing as it streams. Each
        paragraph is read in its own call, anchored to the mood's reference
        clip, so long text doesn't drift.
      </p>
    </div>
  )
}

type SnippetsProps = {
  lang: Lang
  setLang: (l: Lang) => void
  codeFor: (l: Lang) => string
}
const langs = Object.keys(LANGS) as Lang[]

/** Tabs above, a plain code block per tab, copy floating in its corner. */
function SnippetTabs({ lang, setLang, codeFor }: SnippetsProps) {
  return (
    <Tabs
      value={lang}
      onValueChange={(v) => setLang(v as Lang)}
      className="gap-2"
    >
      <TabsList>
        {langs.map((l) => (
          <TabsTrigger key={l} value={l}>
            {LANGS[l].label}
          </TabsTrigger>
        ))}
      </TabsList>
      {langs.map((l) => (
        <TabsContent key={l} value={l}>
          <Snippet code={codeFor(l)} lang={l} />
        </TabsContent>
      ))}
    </Tabs>
  )
}

/** A highlighted snippet, copy floating in its corner. */
function Snippet({ code, lang }: { code: string; lang: Lang }) {
  const lines = useHighlightedCode(code, LANGS[lang].highlight)
  return (
    <CodeBlock>
      <CodeBlockActions>
        <CopyButton value={code} />
      </CodeBlockActions>
      <CodeBlockContent className="max-h-80 text-xs">
        {lines.map((line, i) => (
          <CodeBlockLine key={i}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  )
}

/**
 * The code block's copy button, with a fallback: the stock one needs
 * navigator.clipboard, which browsers only give secure contexts, and the
 * mocks are reviewed over plain HTTP on the LAN and tailnet.
 */
function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = React.useState(false)
  React.useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(t)
  }, [copied])
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={copied ? "Copied" : "Copy"}
      onClick={() => copy(value).then(() => setCopied(true))}
    >
      {copied ? <Check /> : <Copy />}
    </Button>
  )
}

function copy(text: string) {
  if (navigator.clipboard && window.isSecureContext)
    return navigator.clipboard.writeText(text)
  const area = document.createElement("textarea")
  area.value = text
  document.body.append(area)
  area.select()
  document.execCommand("copy")
  area.remove()
  return Promise.resolve()
}

function snippet(
  lang: Lang,
  o: { voice: string; input: string; format: Format; speed: number }
) {
  const body: Record<string, unknown> = {
    model: "gobsmith",
    voice: o.voice,
    input: o.input,
  }
  if (o.format !== "mp3") body.response_format = o.format
  if (o.speed !== 1) body.speed = o.speed
  const out = `speech.${o.format}`
  switch (lang) {
    case "curl":
      return `curl http://lipservice:4330/v1/audio/speech \\
  -H "Authorization: Bearer $LIPSERVICE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(body, null, 2).replace(/\n/g, "\n  ")}' \\
  --output ${out}`
    case "js":
      return `const res = await fetch("http://lipservice:4330/v1/audio/speech", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.LIPSERVICE_TOKEN}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(${JSON.stringify(body, null, 2).replace(/\n/g, "\n  ")}),
})
// Audio streams as it's generated: res.body is a ReadableStream.`
    case "python": {
      const extra = [
        o.format !== "mp3" ? `    response_format="${o.format}",` : "",
        o.speed !== 1 ? `    speed=${o.speed},` : "",
      ].filter(Boolean)
      return `from openai import OpenAI

# lipservice speaks OpenAI's audio API.
client = OpenAI(base_url="http://lipservice:4330/v1", api_key=LIPSERVICE_TOKEN)

with client.audio.speech.with_streaming_response.create(
    model="gobsmith",
    voice="${o.voice}",
    input=${JSON.stringify(o.input)},
${extra.length ? extra.join("\n") + "\n" : ""}) as response:
    response.stream_to_file("${out}")`
    }
  }
}
