import { createFileRoute } from "@tanstack/react-router"
import { useVoice } from "@/api/voices"
import { Crumb } from "@/views/app-shell"
import { NewRecording } from "@/views/new-recording"

/** More recordings for a new recorded voice, before choosing its clips. */
export const Route = createFileRoute("/voices/$voiceId/record")({
  staticData: {
    crumb: ({ current }) => <Crumb current={current}>Recordings</Crumb>,
  },
  component: Record,
})

function Record() {
  const voice = useVoice(Route.useParams().voiceId)
  const navigate = Route.useNavigate()
  return (
    <NewRecording
      voice={voice}
      // Its last recording went, and the voice with it.
      onGone={() => navigate({ to: "/new/recorded", replace: true })}
    />
  )
}
