import { createFileRoute, redirect } from "@tanstack/react-router"
import { effectQuery, useEffectRecord } from "@/api/effects"
import { EffectPage } from "@/views/effects-library"

export const Route = createFileRoute("/effects/$effectId/")({
  loader: async ({ context, params }) => {
    const effect = await context.queryClient
      .ensureQueryData(effectQuery(params.effectId))
      .catch(() => null)
    if (effect && !effect.clip) {
      throw redirect({ to: "/effects/$effectId/edit", params, replace: true })
    }
  },
  component: PublishedEffect,
})

function PublishedEffect() {
  const { effectId } = Route.useParams()
  return <EffectPage effect={useEffectRecord(effectId)} />
}
