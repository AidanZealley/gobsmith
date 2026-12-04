import { createFileRoute, redirect } from "@tanstack/react-router"
import { isPublished } from "@/api/types"
import { useVoice, voiceQuery } from "@/api/voices"
import { VoicePage } from "@/views/voice-page"

/** A voice's page. A draft has nothing to show yet, so it opens in its editor. */
export const Route = createFileRoute("/voices/$voiceId/")({
  loader: async ({ context, params }) => {
    // A voice that's missing is the parent's to report.
    const voice = await context.queryClient
      .ensureQueryData(voiceQuery(params.voiceId))
      .catch(() => null)
    if (voice && !isPublished(voice))
      throw redirect({ to: "/voices/$voiceId/edit", params, replace: true })
  },
  component: function Voice() {
    const voice = useVoice(Route.useParams().voiceId)
    return <VoicePage key={voice.id} voice={voice} />
  },
})
