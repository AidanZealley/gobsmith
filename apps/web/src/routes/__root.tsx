import type { QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  Link,
  Outlet,
} from "@tanstack/react-router"
import { AppShell, Crumb } from "@/views/app-shell"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    staticData: {
      crumb: ({ current }) => (
        <Crumb current={current} link={<Link to="/" />}>
          Voices
        </Crumb>
      ),
    },
    component: () => (
      <AppShell>
        <Outlet />
      </AppShell>
    ),
  }
)
