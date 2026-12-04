import { isPublished } from "@/api/types"
import { useVoice } from "@/api/voices"
import { Spinner } from "@/components/ui/spinner"
import { go, usePage } from "@/lib/route"
import { AppShell, type Crumb } from "./app-shell"
import { Forge } from "./forge"
import { MouthsGallery } from "./mouths-gallery"
import { NewRecording } from "./new-recording"
import { RecordingEditor } from "./recording-editor"
import { VoicePage } from "./voice-page"
import { VoicesList } from "./voices-list"

/**
 * The voice library: the home screen is your cast of voices, each voice has a
 * page, and each kind of voice has its editor, which is also where it's made.
 * The page comes from the URL (see `@/lib/route`), and everything here
 * follows it, the breadcrumb included.
 */
export function Library() {
  const page = usePage()
  const query = useVoice(page.name === "home" ? undefined : page.id)
  const voice = query.data
  // A review sheet for the logo's mouths, outside the app's pages.
  const gallery = window.location.hash === "#mouths"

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
            />
          )}
          {/* One place for both editors, so a new voice keeps its editor (and
              what's typed in it) when its first send gives it an id. */}
          {page.name === "edit" &&
            ((voice?.kind ?? "designed") === "designed" ? (
              <Forge
                voice={voice}
                mood={page.mood ?? "base"}
                onMood={(mood) =>
                  go({ name: "edit", id: page.id, mood }, { replace: true })
                }
                onCreated={(id) => go({ name: "edit", id }, { replace: true })}
                onGone={() => go({ name: "edit" }, { replace: true })}
                record={() => go({ name: "new-recording" })}
              />
            ) : (
              voice && (
                <RecordingEditor
                  voice={voice}
                  mood={page.mood ?? "base"}
                  onMood={(mood) =>
                    go({ name: "edit", id: voice.id, mood }, { replace: true })
                  }
                />
              )
            ))}
          {page.name === "new-recording" && (
            <NewRecording
              voice={voice}
              onCreated={(id) =>
                go({ name: "new-recording", id }, { replace: true })
              }
              onGone={() => go({ name: "new-recording" }, { replace: true })}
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
      {failed ? (
        "This voice doesn't exist, or couldn't be loaded."
      ) : (
        <Spinner />
      )}
    </div>
  )
}
