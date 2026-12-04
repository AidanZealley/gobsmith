import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, notFound } from "@tanstack/react-router"
import { isPublished } from "@/api/types"
import { ApiError, voiceQuery } from "@/api/voices"
import { Crumb, PageMessage } from "@/views/app-shell"

/** One voice: its page, its editor, and collecting a new recorded voice's recordings. */
export const Route = createFileRoute("/voices/$voiceId")({
  loader: async ({ context, params }) => {
    try {
      await context.queryClient.ensureQueryData(voiceQuery(params.voiceId))
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) throw notFound()
      throw e
    }
  },
  staticData: { crumb: VoiceCrumb },
  notFoundComponent: () => <PageMessage>This voice doesn't exist.</PageMessage>,
})

function VoiceCrumb({ current }: { current: boolean }) {
  const { voiceId } = Route.useParams()
  // Not suspense: the header shows while the voice loads, or if it's gone.
  const { data: voice, isError } = useQuery(voiceQuery(voiceId))
  return (
    <Crumb
      current={current}
      // A draft has no page of its own: it opens in its editor.
      link={
        voice && isPublished(voice) ? (
          <Link to="/voices/$voiceId" params={{ voiceId }} />
        ) : undefined
      }
    >
      {isError ? "Not found" : (voice?.name ?? "")}
    </Crumb>
  )
}
