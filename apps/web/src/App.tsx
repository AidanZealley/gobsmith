import { QueryClientProvider } from "@tanstack/react-query"
import { queryClient } from "@/api/voices"
import { PlayerProvider } from "@/components/player"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Library } from "@/views/library"

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PlayerProvider>
        <TooltipProvider delay={300}>
          <Library />
        </TooltipProvider>
      </PlayerProvider>
    </QueryClientProvider>
  )
}

export default App
