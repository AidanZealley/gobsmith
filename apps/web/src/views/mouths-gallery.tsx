import { Card } from "@/components/ui/card"
import { MOUTH_NAMES, MouthDoodle } from "@/components/mouths"

/** Review sheet for the mouth doodles, at /#mouths. Delete once they're settled. */
export function MouthsGallery() {
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-3">
      {MOUTH_NAMES.map((name, i) => (
        <Card key={name} className="items-center gap-3 bg-background py-8">
          <MouthDoodle index={i} stroke={2} className="h-24 w-36" />
          <span className="text-sm text-muted-foreground">{name}</span>
        </Card>
      ))}
    </div>
  )
}
