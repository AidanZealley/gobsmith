import { createFileRoute } from "@tanstack/react-router"
import { Crumb } from "@/views/app-shell"
import { MouthsGallery } from "@/views/mouths-gallery"

/** A review sheet for the logo's mouths, outside the app's pages. */
export const Route = createFileRoute("/mouths")({
  staticData: {
    crumb: ({ current }) => <Crumb current={current}>Mouths</Crumb>,
  },
  component: MouthsGallery,
})
