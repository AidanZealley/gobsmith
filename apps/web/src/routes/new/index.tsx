import { createFileRoute } from "@tanstack/react-router"
import { Crumb } from "@/views/app-shell"
import { NewVoice } from "@/views/new-voice"

/** Choosing how to make a new voice: design it, or clone a recording. */
export const Route = createFileRoute("/new/")({
  staticData: {
    crumb: ({ current }) => <Crumb current={current}>New voice</Crumb>,
  },
  component: NewVoice,
})
