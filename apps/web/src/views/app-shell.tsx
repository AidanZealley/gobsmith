import * as React from "react"
import { useMutationState, useQueryClient } from "@tanstack/react-query"
import { AudioLines, CircleAlert, Moon, Sun, X } from "lucide-react"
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
import { Logo, useColorMode } from "@/components/shared"

/** A step in the breadcrumb trail; the last one is the current page. */
export type Crumb = { label: string; go?: () => void }

/**
 * The app's frame: a collapsible sidebar (logo, sections, colour mode) and a
 * header with the breadcrumb trail above each page. Collapsed, the sidebar
 * keeps just the mouth and the section icons.
 */
export function AppShell({
  crumbs,
  home,
  children,
}: {
  crumbs: Crumb[]
  home: () => void
  children: React.ReactNode
}) {
  const mode = useColorMode()
  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <button
            type="button"
            onClick={home}
            aria-label="Voices"
            className="flex h-10 items-center rounded-md px-2 outline-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0 focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <Logo />
          </button>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              <SidebarMenuItem>
                {/* The only section so far: everything is voices. */}
                <SidebarMenuButton isActive tooltip="Voices" onClick={home}>
                  <AudioLines />
                  <span>Voices</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip={mode.dark ? "Light mode" : "Dark mode"}
                onClick={mode.toggle}
              >
                {mode.dark ? <Sun /> : <Moon />}
                <span>{mode.dark ? "Light mode" : "Dark mode"}</span>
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
              {crumbs.map((c, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <BreadcrumbSeparator />}
                  <BreadcrumbItem>
                    {i === crumbs.length - 1 || !c.go ? (
                      <BreadcrumbPage>{c.label}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink
                        render={<button type="button" onClick={c.go} />}
                      >
                        {c.label}
                      </BreadcrumbLink>
                    )}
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
