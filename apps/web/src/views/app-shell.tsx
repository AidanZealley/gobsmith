import * as React from "react"
import { useMutationState, useQueryClient } from "@tanstack/react-query"
import {
  Link,
  useMatchRoute,
  useMatches,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router"
import { cn } from "cn"
import { AudioLines, CircleAlert, Mic, Moon, Sun, Waves, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Backdrop } from "@/components/backdrops"
import { GobLoader } from "@/components/mouths"
import { Logo, useColorMode } from "@/components/shared"

/**
 * The app's frame: a collapsible sidebar (logo, sections, colour mode) and a
 * header with the breadcrumb trail above each page. Collapsed, the sidebar
 * keeps just the mouth and the section icons. Each route that's a step in
 * the trail names its own (`staticData.crumb`).
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const mode = useColorMode()
  const matchRoute = useMatchRoute()
  const isVoiceCreation = Boolean(matchRoute({ to: "/new" }))
  const isEffects = Boolean(matchRoute({ to: "/effects", fuzzy: true }))
  const crumbs = useMatches().flatMap((m) =>
    m.staticData.crumb ? [{ id: m.id, Crumb: m.staticData.crumb }] : []
  )
  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <Link
            to="/"
            aria-label="Voices"
            className="flex h-10 items-center rounded-md px-2 outline-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0 focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <Logo />
          </Link>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={!isVoiceCreation && !isEffects}
                  tooltip="Voices"
                  render={<Link to="/" />}
                >
                  <AudioLines />
                  <span>Voices</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isVoiceCreation}
                  tooltip="Voice Creation"
                  render={<Link to="/new" />}
                >
                  <Mic />
                  <span>Voice Creation</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isEffects}
                  tooltip="Effects"
                  render={<Link to="/effects" />}
                >
                  <Waves />
                  <span>Effects</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem className="flex justify-center">
              <SidebarMenuButton
                aria-label={
                  mode.dark ? "Switch to light mode" : "Switch to dark mode"
                }
                className="w-8 justify-center"
                onClick={mode.toggle}
              >
                {mode.dark ? <Sun /> : <Moon />}
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="isolate">
        <Backdrop />
        <header className="sticky top-0 z-20 flex h-14 shrink-0 flex-row items-center gap-2 border-b bg-background/85 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mr-2 data-vertical:h-4 data-vertical:self-center"
          />
          <Breadcrumb>
            <BreadcrumbList>
              {crumbs.map(({ id, Crumb }, i) => (
                <React.Fragment key={id}>
                  {i > 0 && <BreadcrumbSeparator />}
                  <BreadcrumbItem>
                    <Crumb current={i === crumbs.length - 1} />
                  </BreadcrumbItem>
                </React.Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        </header>
        <div className="mx-auto w-full max-w-6xl px-6 py-6 md:px-10 md:py-10">
          {children}
        </div>
        <ErrorBar />
      </SidebarInset>
    </SidebarProvider>
  )
}

/** One step in the breadcrumb trail: a link, unless it's where you are. */
export function Crumb({
  current,
  link,
  children,
}: {
  current: boolean
  /** A `<Link>` to the step's page. */
  link?: React.ReactElement
  children: React.ReactNode
}) {
  return current || !link ? (
    <BreadcrumbPage>{children}</BreadcrumbPage>
  ) : (
    <BreadcrumbLink render={link}>{children}</BreadcrumbLink>
  )
}

/**
 * A page whose content sits in the middle of the window below the header,
 * however little there is of it.
 */
export function CenteredPage({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    // The window's height, less the header (3.5rem) and the page's padding.
    <div
      className={cn(
        "flex min-h-[calc(100svh-6.5rem)] flex-col items-center justify-center md:min-h-[calc(100svh-8.5rem)]",
        className
      )}
    >
      {children}
    </div>
  )
}

/** A page with nothing to show but a sentence: not found, or failed. */
export function PageMessage({ children }: { children: React.ReactNode }) {
  return (
    <CenteredPage className="gap-4 text-center text-muted-foreground">
      {children}
    </CenteredPage>
  )
}

/** A page still loading, after a moment. */
export function Pending() {
  return (
    <CenteredPage className="text-muted-foreground">
      <GobLoader />
    </CenteredPage>
  )
}

/** A page that couldn't load, such as the server being down. */
export function PageError({ error }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <PageMessage>
      <p>
        Couldn't load this page:{" "}
        {error instanceof Error ? error.message : String(error)}
      </p>
      <Button variant="outline" onClick={() => void router.invalidate()}>
        Try again
      </Button>
    </PageMessage>
  )
}

/**
 * The last change the server turned down, until it's dismissed. Failed
 * changes stay in TanStack Query's mutation cache, so that's what this reads.
 */
function ErrorBar() {
  const client = useQueryClient()
  const failed = useMutationState({
    filters: { status: "error" },
    select: (m) => m,
  }).at(-1)
  if (!failed) return null
  return (
    <div
      role="alert"
      className="fixed right-4 bottom-4 z-50 flex max-w-md flex-row items-start gap-3 rounded-lg border bg-background p-3 pl-4 text-sm shadow-lg"
    >
      <CircleAlert className="size-4 shrink-0 translate-y-0.5 text-destructive" />
      <span className="flex-1">{failed.state.error?.message}</span>
      <Button
        size="icon-xs"
        variant="ghost"
        aria-label="Dismiss"
        onClick={() => client.getMutationCache().remove(failed)}
      >
        <X />
      </Button>
    </div>
  )
}
