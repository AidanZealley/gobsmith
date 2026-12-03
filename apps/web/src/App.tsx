import { TooltipProvider } from "@/components/ui/tooltip"
import { PlayerProvider } from "@/mock/player"
import { StudioProvider } from "@/mock/studio"
import { Library } from "@/views/library"

export function App() {
  return (
    <StudioProvider>
      <PlayerProvider>
        <TooltipProvider delay={300}>
          <Library />
        </TooltipProvider>
      </PlayerProvider>
    </StudioProvider>
  )
}

export default App
