import { createFileRoute, stripSearchParams } from "@tanstack/react-router"
import { z } from "zod"
import { voicesQuery } from "@/api/voices"
import { VoicesList } from "@/views/voices-list"

const search = z.object({
  tab: z.enum(["all", "favourites"]).catch("all").default("all"),
  q: z.string().catch("").default(""),
  kinds: z
    .array(z.enum(["designed", "recorded"]))
    .catch([])
    .default([]),
  sort: z.enum(["newest", "name", "moods"]).catch("newest").default("newest"),
})

/** The library. Its tab, search, filters and sort are in the URL, so going back to it keeps them. */
export const Route = createFileRoute("/")({
  validateSearch: search,
  // The defaults stay out of the URL.
  search: { middlewares: [stripSearchParams(search.parse({}))] },
  loader: ({ context }) => context.queryClient.ensureQueryData(voicesQuery),
  component: VoicesList,
})
