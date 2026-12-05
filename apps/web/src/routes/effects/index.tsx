import { createFileRoute } from "@tanstack/react-router"
import { effectsQuery } from "@/api/effects"
import { EffectsList } from "@/views/effects-library"

export const Route = createFileRoute("/effects/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(effectsQuery),
  component: EffectsList,
})
