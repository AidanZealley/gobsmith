import { createFileRoute, useLocation } from "@tanstack/react-router"
import { Crumb } from "@/views/app-shell"
import { Forge } from "@/views/forge"

/** A new designed voice. Its first send creates it and moves to its editor. */
export const Route = createFileRoute("/new/designed")({
  staticData: {
    crumb: ({ current }) => <Crumb current={current}>New designed voice</Crumb>,
  },
  component: NewVoice,
})

function NewVoice() {
  const navigate = Route.useNavigate()
  const initial = useLocation({ select: (l) => l.state })
  return (
    <Forge
      voice={undefined}
      mood="base"
      initial={initial}
      onCreated={(voiceId, draft) =>
        navigate({
          to: "/voices/$voiceId/edit",
          params: { voiceId },
          state: { draft },
          replace: true,
        })
      }
    />
  )
}
