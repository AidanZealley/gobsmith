import * as React from "react"
import { useStudio } from "@/mock/studio"
import { AppShell, type Crumb } from "./app-shell"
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
 * The page is the one value everything here follows, the breadcrumb included.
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

  const home = () => go({ name: "home" })
  const voices: Crumb = { label: "Voices", go: home }
  const name = (id: string) => studio.voice(id)?.name || "New voice"
  const crumbs: Crumb[] =
    page.name === "home"
      ? [{ label: "Voices" }]
      : page.name === "voice"
        ? [voices, { label: name(page.id) }]
        : page.name === "new-recording"
          ? [voices, { label: "New recorded voice" }]
          : studio.voices.some((v) => v.id === page.id)
            ? [
                voices,
                {
                  label: name(page.id),
                  go: () => go({ name: "voice", id: page.id }),
                },
                { label: "Edit" },
              ]
            : [voices, { label: "New voice" }]

  return (
    <AppShell crumbs={crumbs} home={home}>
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
          />
        ))}
      {page.name === "new-recording" && (
        <NewRecording
          voiceId={page.id}
          onContinue={() => go({ name: "edit", id: page.id })}
        />
      )}
    </AppShell>
  )
}

/** A voice's page, looked up from the library so it stays current as the voice changes. */
function VoiceRoute({ id, go }: { id: string; go: (p: Page) => void }) {
  const { voices } = useStudio()
  const voice = voices.find((v) => v.id === id)!
  return (
    <VoicePage
      voice={voice}
      edit={(mood) => go({ name: "edit", id, mood })}
      addMood={() => go({ name: "edit", id, addingMood: true })}
    />
  )
}
