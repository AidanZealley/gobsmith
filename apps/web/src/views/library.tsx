import * as React from "react"
import { isPublished } from "@/api/types"
import { useVoice } from "@/api/voices"
import { Spinner } from "@/components/ui/spinner"
import { AppShell, type Crumb } from "./app-shell"
import { Forge } from "./forge"
import { MouthsGallery } from "./mouths-gallery"
import { NewRecording } from "./new-recording"
import { RecordingEditor } from "./recording-editor"
import { VoicePage } from "./voice-page"
import { VoicesList } from "./voices-list"

/**
 * Editing a voice, or making one. A new voice has no id until its first
 * round or recording creates it on the server; then the page gets the id.
 */
type Edit = { id?: string; mood?: string; addingMood?: boolean }

type Page =
  | { name: "home" }
  | { name: "voice"; id: string }
  | ({ name: "edit" } & Edit)
  | { name: "new-recording"; id?: string }

/**
 * The voice library: the home screen is your cast of voices, each voice has a
 * page, and each kind of voice has its editor, which is also where it's made.
 * The page is the one value everything here follows, the breadcrumb included.
 */
export function Library() {
  const [page, setPage] = React.useState<Page>({ name: "home" })
  const query = useVoice(page.name === "home" ? undefined : page.id)
  const voice = query.data
  // A review sheet for the logo's mouths, outside the app's pages.
  const gallery = window.location.hash === "#mouths"
  const go = (p: Page) => {
    setPage(p)
    window.scrollTo(0, 0)
  }

  const home = () => go({ name: "home" })
  const voices: Crumb = { label: "Voices", go: home }
  const name = voice?.name ?? ""
  const crumbs: Crumb[] =
    page.name === "home"
      ? [{ label: "Voices" }]
      : page.name === "voice"
        ? [voices, { label: name }]
        : page.name === "new-recording"
          ? [voices, { label: "New recorded voice" }]
          : voice && isPublished(voice)
            ? [
                voices,
                { label: name, go: () => go({ name: "voice", id: voice.id }) },
                { label: "Edit" },
              ]
            : [voices, { label: name || "New voice" }]

  // A voice that's still loading, or gone.
  const waiting = page.name !== "home" && page.id && !voice
  return (
    <AppShell crumbs={crumbs} home={home}>
      {gallery && <MouthsGallery />}
      {!gallery && page.name === "home" && (
        <VoicesList
          open={(v) =>
            go(
              isPublished(v)
                ? { name: "voice", id: v.id }
                : { name: "edit", id: v.id }
            )
          }
          edit={(id) => go({ name: "edit", id })}
          create={() => go({ name: "edit" })}
        />
      )}
      {waiting ? (
        <Loading failed={query.isError} />
      ) : (
        <>
          {page.name === "voice" && voice && (
            <VoicePage
              key={voice.id}
              voice={voice}
              edit={(mood) => go({ name: "edit", id: voice.id, mood })}
              addMood={() =>
                go({ name: "edit", id: voice.id, addingMood: true })
              }
            />
          )}
          {/* One place for both editors, so a new voice keeps its editor (and
              what's typed in it) when its first send gives it an id. */}
          {page.name === "edit" &&
            ((voice?.kind ?? "designed") === "designed" ? (
              <Forge
                voice={voice}
                mood={page.mood}
                addingMood={page.addingMood}
                onCreated={(id) => setPage({ name: "edit", id })}
                record={() => go({ name: "new-recording" })}
              />
            ) : (
              voice && (
                <RecordingEditor
                  voice={voice}
                  mood={page.mood}
                  addingMood={page.addingMood}
                />
              )
            ))}
          {page.name === "new-recording" && (
            <NewRecording
              voice={voice}
              onCreated={(id) => setPage({ name: "new-recording", id })}
              onContinue={(id) => go({ name: "edit", id })}
            />
          )}
        </>
      )}
    </AppShell>
  )
}

function Loading({ failed }: { failed: boolean }) {
  return (
    <div className="grid place-items-center py-24 text-muted-foreground">
      {failed ? "Couldn't load this voice." : <Spinner />}
    </div>
  )
}
