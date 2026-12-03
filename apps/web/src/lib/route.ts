import * as React from "react"

/**
 * Where the app is. The URL owns it, so a refresh or a shared link lands on
 * the same page; everything else reads `usePage` and moves with `go`. No
 * router: four pages fit in one parse and one format over the History API.
 *
 *   /                          the library
 *   /voices/:id                a voice's page
 *   /voices/:id/edit?mood=m    its editor, on one mood
 *   /new                       the editor, on a new designed voice
 *   /new/recorded              collecting recordings for a new recorded voice
 *   /voices/:id/record         …once the first one has made it
 *
 * A new voice has no id until its first round or recording creates it on the
 * server; then the page moves to the id in place (`replace`).
 */
export type Page =
  | { name: "home" }
  | { name: "voice"; id: string }
  | { name: "edit"; id?: string; mood?: string }
  | { name: "new-recording"; id?: string }

export function parse(path: string, search = ""): Page {
  const [, a, b, c] = path.split("/").map(decodeURIComponent)
  if (a === "new")
    return b === "recorded" ? { name: "new-recording" } : { name: "edit" }
  if (a === "voices" && b) {
    if (c === "edit")
      return {
        name: "edit",
        id: b,
        mood: new URLSearchParams(search).get("mood") ?? undefined,
      }
    if (c === "record") return { name: "new-recording", id: b }
    return { name: "voice", id: b }
  }
  return { name: "home" }
}

export function href(page: Page): string {
  const voice = (id: string) => `/voices/${encodeURIComponent(id)}`
  switch (page.name) {
    case "home":
      return "/"
    case "voice":
      return voice(page.id)
    case "edit":
      if (!page.id) return "/new"
      return (
        `${voice(page.id)}/edit` +
        (page.mood && page.mood !== "base"
          ? `?mood=${encodeURIComponent(page.mood)}`
          : "")
      )
    case "new-recording":
      return page.id ? `${voice(page.id)}/record` : "/new/recorded"
  }
}

const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  window.addEventListener("popstate", fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener("popstate", fn)
  }
}
// The snapshot is the URL itself, so React re-renders only when it changes.
const snapshot = () => location.pathname + location.search

/** The current page, from the URL. */
export function usePage(): Page {
  const url = React.useSyncExternalStore(subscribe, snapshot)
  return React.useMemo(() => {
    const u = new URL(url, location.origin)
    return parse(u.pathname, u.search)
  }, [url])
}

/**
 * Move to a page. `replace` swaps the current history entry instead, for the
 * page changing in place: a new voice getting its id, another mood picked.
 */
export function go(page: Page, { replace = false } = {}) {
  const url = href(page)
  if (url === snapshot()) return
  if (replace) history.replaceState(null, "", url)
  else {
    history.pushState(null, "", url)
    window.scrollTo(0, 0)
  }
  listeners.forEach((fn) => fn())
}
