import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import { queryClient } from "@/api/voices"
import { PlayerProvider } from "@/components/player"
import { TooltipProvider } from "@/components/ui/tooltip"
import { router } from "./router"

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PlayerProvider>
        <TooltipProvider delay={300}>
          <RouterProvider router={router} />
        </TooltipProvider>
      </PlayerProvider>
    </QueryClientProvider>
  )
}

export default App
