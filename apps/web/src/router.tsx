import { createRouter } from "@tanstack/react-router"
import { queryClient } from "@/api/voices"
import { PageMessage, Pending, PageError } from "@/views/app-shell"
import type { Draft } from "@/views/composer"
import { routeTree } from "./routeTree.gen"

/**
 * The app's pages, from the files in ./routes (the plugin writes
 * routeTree.gen.ts from them). The URL owns where you are: a voice and its
 * mood, the library's tab, filters and sort. TanStack Query owns the data:
 * loaders only make sure it's cached (and links preload it on hover), and
 * pages read it from Query, so a change shows everywhere at once.
 */
export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  // Query decides when its data is stale, so the router always asks it.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultPendingComponent: Pending,
  defaultErrorComponent: PageError,
  defaultNotFoundComponent: () => (
    <PageMessage>There's no page here.</PageMessage>
  ),
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
  interface StaticDataRouteOption {
    /** The route's step in the breadcrumb trail; `current` when it's the last. */
    crumb?: React.ComponentType<{ current: boolean }>
  }
  interface HistoryState {
    /**
     * The composer's draft and the voice's name, carried across the moment a
     * new voice's first send creates it (/new → /voices/:id/edit), and back
     * if its last take is removed.
     */
    draft?: Draft
    name?: string
  }
}
