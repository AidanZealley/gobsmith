import * as React from "react"
import { Logo, ThemeToggle } from "@/mock/shared"
import { useStudio } from "@/mock/studio"
import { Forge } from "./forge"
import { NewRecording } from "./new-recording"
import { RecordingEditor } from "./recording-editor"
import { VoicePage } from "./voice-page"
import { MouthsGallery } from "./mouths-gallery"
import { VoicesList } from "./voices-list"

type Page =
  | { name: "home" }
  | { name: "voice"; id: string }
  | { name: "edit"; id: string; mood?: string; addingMood?: boolean }
  | { name: "new-recording"; id: string }

/**
 * The voice library: the home screen is your cast of voices, each voice has a
 * page, and each kind of voice has its editor, which is also where it's made.
 */
export function Library() {
  const studio = useStudio()
  const [page, setPage] = React.useState<Page>({ name: "home" })
  // A review sheet for the logo's mouths, outside the app's pages.
  const gallery = window.location.hash === "#mouths"
  const go = (p: Page) => {
    setPage(p)
    window.scrollTo(0, 0)
  }
  /** Leave an editor: to the voice's page, or home if it's still a draft. */
  const leave = (id: string) =>
    go(
      studio.voices.some((v) => v.id === id)
        ? { name: "voice", id }
        : { name: "home" }
    )

  return (
    <div className="min-h-svh bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px]">
      <AppBar home={() => go({ name: "home" })} />
      <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">
        {gallery && <MouthsGallery />}
        {!gallery && page.name === "home" && (
          <VoicesList
            open={(id) => go({ name: "voice", id })}
            create={() =>
              go({ name: "edit", id: studio.createDraft("designed") })
            }
          />
        )}
        {page.name === "voice" && (
          <VoiceRoute key={page.id} id={page.id} go={go} />
        )}
        {page.name === "edit" &&
          (studio.voice(page.id)!.source.kind === "designed" ? (
            <Forge
              key={page.id}
              voiceId={page.id}
              mood={page.mood}
              addingMood={page.addingMood}
              back={() => leave(page.id)}
              record={() =>
                go({
                  name: "new-recording",
                  id: studio.createDraft("recorded"),
                })
              }
            />
          ) : (
            <RecordingEditor
              key={page.id}
              voiceId={page.id}
              mood={page.mood}
              addingMood={page.addingMood}
              back={() => leave(page.id)}
            />
          ))}
        {page.name === "new-recording" && (
          <NewRecording
            voiceId={page.id}
            back={() => go({ name: "home" })}
            onContinue={() => go({ name: "edit", id: page.id })}
          />
        )}
      </div>
    </div>
  )
}

/** The same on every page: the logo home, and the theme toggle. */
function AppBar({ home }: { home: () => void }) {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl flex-row items-center justify-between gap-3 px-4">
        <button onClick={home} aria-label="Voices">
          <Logo />
        </button>
        <ThemeToggle />
      </div>
    </header>
  )
}

/** A voice's page, looked up from the library so it stays current as the voice changes. */
function VoiceRoute({ id, go }: { id: string; go: (p: Page) => void }) {
  const { voices } = useStudio()
  const voice = voices.find((v) => v.id === id)!
  return (
    <VoicePage
      voice={voice}
      back={() => go({ name: "home" })}
      edit={(mood) => go({ name: "edit", id, mood })}
      addMood={() => go({ name: "edit", id, addingMood: true })}
    />
  )
}
