import { createFileRoute } from "@tanstack/react-router"
import { Crumb } from "@/views/app-shell"
import { EffectDesigner } from "@/views/effect-designer"

export const Route = createFileRoute("/effects/new")({
  staticData: {
    crumb: ({ current }) => <Crumb current={current}>New effect</Crumb>,
  },
  component: NewEffect,
})

function NewEffect() {
  const navigate = Route.useNavigate()
  return (
    <EffectDesigner
      onCreated={(effectId) =>
        void navigate({
          to: "/effects/$effectId/edit",
          params: { effectId },
          replace: true,
        })
      }
    />
  )
}
