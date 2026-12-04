import {
  createFileRoute,
  stripSearchParams,
  useLocation,
} from "@tanstack/react-router"
import { z } from "zod"
import { useVoice } from "@/api/voices"
import { Crumb } from "@/views/app-shell"
import { Forge } from "@/views/forge"
import { RecordingEditor } from "@/views/recording-editor"

/** A voice's editor, on one mood (`?mood=`, the base voice when it's left out). */
export const Route = createFileRoute("/voices/$voiceId/edit")({
  validateSearch: z.object({ mood: z.string().catch("base").default("base") }),
  search: { middlewares: [stripSearchParams({ mood: "base" })] },
  staticData: { crumb: ({ current }) => <Crumb current={current}>Edit</Crumb> },
  component: Edit,
})

function Edit() {
  const voice = useVoice(Route.useParams().voiceId)
  const { mood } = Route.useSearch()
  const navigate = Route.useNavigate()
  const initial = useLocation({ select: (l) => l.state })
  // Picking another mood changes this page, not where you've been.
  const onMood = (mood: string) => navigate({ search: { mood }, replace: true })
  return voice.kind === "designed" ? (
    <Forge
      voice={voice}
      mood={mood}
      onMood={onMood}
      initial={initial}
      onGone={(draft, name) =>
        navigate({ to: "/new/designed", state: { draft, name }, replace: true })
      }
    />
  ) : (
    <RecordingEditor voice={voice} mood={mood} onMood={onMood} />
  )
}
