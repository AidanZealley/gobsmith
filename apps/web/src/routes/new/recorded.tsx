import { createFileRoute } from "@tanstack/react-router"
import { Crumb } from "@/views/app-shell"
import { NewRecording } from "@/views/new-recording"

/** A new recorded voice. Its first recording creates it. */
export const Route = createFileRoute("/new/recorded")({
  staticData: {
    crumb: ({ current }) => <Crumb current={current}>New recorded voice</Crumb>,
  },
  component: NewRecordedVoice,
})

function NewRecordedVoice() {
  const navigate = Route.useNavigate()
  return (
    <NewRecording
      voice={undefined}
      onCreated={(voiceId) =>
        navigate({
          to: "/voices/$voiceId/record",
          params: { voiceId },
          replace: true,
        })
      }
    />
  )
}
