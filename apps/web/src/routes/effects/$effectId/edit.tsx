import { createFileRoute } from "@tanstack/react-router"
import { useEffectRecord } from "@/api/effects"
import { Crumb } from "@/views/app-shell"
import { EffectDesigner } from "@/views/effect-designer"

export const Route = createFileRoute("/effects/$effectId/edit")({
  staticData: {
    crumb: ({ current }) => <Crumb current={current}>Designer</Crumb>,
  },
  component: EditEffect,
})

function EditEffect() {
  const { effectId } = Route.useParams()
  return <EffectDesigner key={effectId} effect={useEffectRecord(effectId)} />
}
