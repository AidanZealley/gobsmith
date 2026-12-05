import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, notFound } from "@tanstack/react-router"
import { effectQuery } from "@/api/effects"
import { ApiError } from "@/api/voices"
import { Crumb, PageMessage } from "@/views/app-shell"

export const Route = createFileRoute("/effects/$effectId")({
  loader: async ({ context, params }) => {
    try {
      await context.queryClient.ensureQueryData(effectQuery(params.effectId))
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  staticData: { crumb: EffectCrumb },
  notFoundComponent: () => (
    <PageMessage>This effect doesn't exist.</PageMessage>
  ),
})

function EffectCrumb({ current }: { current: boolean }) {
  const { effectId } = Route.useParams()
  const { data: effect, isError } = useQuery(effectQuery(effectId))
  return (
    <Crumb
      current={current}
      link={
        effect?.clip ? (
          <Link to="/effects/$effectId" params={{ effectId }} />
        ) : undefined
      }
    >
      {isError ? "Not found" : (effect?.name ?? "")}
    </Crumb>
  )
}
