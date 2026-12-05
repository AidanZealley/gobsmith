import {
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { request, send } from "./voices"

export type EffectSummary = {
  id: string
  name: string
  clip: string | null
  created: number
}

export type EffectTake = {
  id: string
  n: number
  seed: number
  status: "pending" | "ready" | "failed"
}

export type EffectRound = {
  id: string
  n: number
  prompt: string
  seconds: number
  takes: EffectTake[]
}

export type Effect = EffectSummary & { rounds: EffectRound[] }

export const effectsQuery = queryOptions({
  queryKey: ["effects"],
  queryFn: () => request<EffectSummary[]>("/api/effects"),
})

export const effectQuery = (id: string) =>
  queryOptions({
    queryKey: ["effect", id],
    queryFn: () => request<Effect>(`/api/effects/${id}`),
    refetchInterval: ({ state }) =>
      state.data?.rounds.some((round) =>
        round.takes.some((take) => take.status === "pending")
      )
        ? 1000
        : false,
  })

export const useEffectRecord = (id: string) =>
  useSuspenseQuery(effectQuery(id)).data

export const effectsApi = {
  addRound: (body: {
    effect?: string
    name: string
    prompt: string
    seconds: number
  }) => send<Effect>("POST", "/api/effects/rounds", body),
  moreTakes: (round: string) =>
    send<Effect>("POST", `/api/effects/rounds/${round}/takes`),
  retry: (take: string) =>
    send<Effect>("POST", `/api/effects/takes/${take}/retry`),
  removeTake: (take: string) =>
    request<Effect>(`/api/effects/takes/${take}`, { method: "DELETE" }),
  patch: (id: string, body: { name?: string; clip?: string }) =>
    send<Effect>("PATCH", `/api/effects/${id}`, body),
  remove: (id: string) =>
    request<{ deleted: string }>(`/api/effects/${id}`, { method: "DELETE" }),
}

export function useEffectChange<
  T extends Effect | { deleted: string } = Effect,
>() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (change: () => Promise<T>) => change(),
    onSuccess: async (effect) => {
      const key = effectQuery(
        "deleted" in effect ? effect.deleted : effect.id
      ).queryKey
      await client.cancelQueries({ queryKey: key })
      if ("deleted" in effect) {
        client.removeQueries({ queryKey: key })
      } else {
        client.setQueryData(key, effect)
      }
      void client.invalidateQueries({ queryKey: effectsQuery.queryKey })
    },
  })
}
