import {
  QueryClient,
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import type { Recording, Voice, VoiceSummary } from "./types"

/**
 * Talking to the server's /api. The server owns the voices; TanStack Query
 * is the app's cache of them. Each read is a `queryOptions`, shared by the
 * route that loads it and the views that show it. Every change returns the
 * voice as it now is, which goes straight into the cache.
 */

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      // A voice that isn't there won't appear by asking again.
      retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 3,
    },
  },
})

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers:
      init?.body instanceof FormData
        ? init.headers
        : { "Content-Type": "application/json", ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(
      body?.error?.message ?? body?.detail ?? `${res.status} ${res.statusText}`,
      res.status
    )
  }
  return res.json()
}

export const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(path, {
    method,
    body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
  })

export const voicesQuery = queryOptions({
  queryKey: ["voices"],
  queryFn: () => request<VoiceSummary[]>("/api/voices"),
})

/** Anything the GPU is still working on, so the voice is worth asking again. */
const busy = (v: Voice) =>
  v.rounds.some((r) => r.takes.some((t) => t.status === "pending")) ||
  v.recordings.some((r) => r.status === "pending")

/** A voice with its history. Polls while takes or recordings are pending. */
export const voiceQuery = (id: string) =>
  queryOptions({
    queryKey: ["voice", id],
    queryFn: () => request<Voice>(`/api/voices/${id}`),
    refetchInterval: (q) => (q.state.data && busy(q.state.data) ? 1000 : false),
  })

/** A voice its route has loaded, kept fresh by Query. */
export const useVoice = (id: string) => useSuspenseQuery(voiceQuery(id)).data

export const configQuery = queryOptions({
  queryKey: ["config"],
  queryFn: () =>
    request<{ apiKeyRequired: boolean; langs: string[] }>("/api/config"),
  staleTime: Infinity,
})

/** What a change leaves behind: the voice as it now is, or that it's gone. */
export type Changed = Voice | { deleted: string }

/** The changes the app can make. Each resolves to the changed voice, or that it's gone. */
export const api = {
  patchVoice: (
    id: string,
    patch: {
      name?: string
      favourite?: boolean
      lang?: string
      sample_text?: string
    }
  ) => send<Voice>("PATCH", `/api/voices/${id}`, patch),
  /** The voice, its moods and all their audio. Apps lose it at once. */
  deleteVoice: (id: string) =>
    send<{ deleted: string }>("DELETE", `/api/voices/${id}`),
  /** A new, empty mood. It's the voice's newest, so its last. */
  addMood: (id: string, name: string) =>
    send<Voice>("POST", `/api/voices/${id}/moods`, { name }),
  /** Rename a mood, or make a take or sentence its clip (apps hear it straight away). */
  patchMood: (
    id: string,
    mood: string,
    patch: { name?: string; clip?: string }
  ) => send<Voice>("PATCH", `/api/voices/${id}/moods/${mood}`, patch),
  selectReferenceClip: (
    id: string,
    mood: string,
    clip: string,
    selected: boolean
  ) =>
    send<Voice>("PUT", `/api/voices/${id}/moods/${mood}/reference/${clip}`, {
      selected,
    }),
  /** Not the base voice: that's the voice itself. */
  deleteMood: (id: string, mood: string) =>
    send<Voice>("DELETE", `/api/voices/${id}/moods/${mood}`),
  /** A round of takes. Without `voice`, it starts a new designed voice. */
  addRound: (round: {
    voice?: string
    name?: string
    mood: string
    prompt: string
    line: string
    seed: number | null
    temperature: number
  }) => send<Voice>("POST", "/api/rounds", round),
  moreTakes: (round: string) =>
    send<Voice>("POST", `/api/rounds/${round}/takes`),
  retryTake: (take: string) => send<Voice>("POST", `/api/takes/${take}/retry`),
  /** Its round goes too once it's empty, and an unpublished voice's last take takes the voice with it. */
  removeTake: (take: string) => send<Changed>("DELETE", `/api/takes/${take}`),
  /** A recording to transcribe and cut. Without `voice`, it starts a new recorded voice. */
  addRecording: (r: {
    voice?: string
    name?: string
    mood: string
    source: Recording["source"]
    file: Blob
    filename: string
  }) => {
    const form = new FormData()
    if (r.voice) form.set("voice", r.voice)
    if (r.name) form.set("name", r.name)
    form.set("mood", r.mood)
    form.set("source", r.source)
    form.set("file", r.file, r.filename)
    return send<Voice>("POST", "/api/recordings", form)
  },
  retryRecording: (id: string) =>
    send<Voice>("POST", `/api/recordings/${id}/retry`),
  /** An unpublished voice's last recording takes the voice with it. */
  removeRecording: (id: string) =>
    send<Changed>("DELETE", `/api/recordings/${id}`),
}

/**
 * Run one of `api`'s changes: the voice it returns replaces the cached one
 * (or leaves the cache, if it's gone), and the library list refreshes. A
 * failure shows in the app shell's error bar. `T` is `Changed` for changes
 * that can remove the voice.
 */
export function useChange<T extends Changed = Voice>() {
  const client = useQueryClient()
  return useMutation<T, Error, () => Promise<T>>({
    mutationFn: (change) => change(),
    onSuccess: (changed) => {
      if ("deleted" in changed)
        client.removeQueries({ queryKey: ["voice", changed.deleted] })
      else client.setQueryData(["voice", changed.id], changed)
      void client.invalidateQueries({ queryKey: ["voices"] })
    },
  })
}
