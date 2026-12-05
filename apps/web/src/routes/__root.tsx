import type { QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  Link,
  Outlet,
  useMatchRoute,
} from "@tanstack/react-router"
import { AppShell, Crumb } from "@/views/app-shell"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    staticData: {
      crumb: LibraryCrumb,
    },
    component: () => (
      <AppShell>
        <Outlet />
      </AppShell>
    ),
  }
)

function LibraryCrumb({ current }: { current: boolean }) {
  const matchRoute = useMatchRoute()
  const effects = Boolean(matchRoute({ to: "/effects", fuzzy: true }))
  return (
    <Crumb current={current} link={<Link to={effects ? "/effects" : "/"} />}>
      {effects ? "Effects" : "Voices"}
    </Crumb>
  )
}
