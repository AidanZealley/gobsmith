import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import {
  EllipsisVertical,
  Heart,
  Languages,
  Pencil,
  TextCursorInput,
  Trash2,
} from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  isPublished,
  speechId,
  type Mood,
  type VoiceSummary as Voice,
} from "@/api/types"
import { api, configQuery, useChange } from "@/api/voices"

/**
 * Everything you can do to a voice as a whole: favourite it, rename it, set
 * its language, delete it. The same menu sits on its tile, its page and its
 * editor; callers can put their own items (Edit, Use) above these.
 */
export function VoiceMenu({
  voice,
  children,
  open,
  onOpenChange,
  className,
}: {
  voice: Voice
  /** Items above the voice's own. */
  children?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
}) {
  const change = useChange()
  const remove = useChange<{ deleted: string }>()
  const [dialog, setDialog] = React.useState<"rename" | "delete" | null>(null)
  const langs = useQuery(configQuery).data?.langs ?? [voice.lang]
  const navigate = useNavigate()
  const close = (o: boolean) => !o && setDialog(null)

  return (
    <>
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger
          render={
            <Button
              size="icon"
              variant="ghost"
              className={cn("text-muted-foreground", className)}
              aria-label={`More for ${voice.name}`}
            >
              <EllipsisVertical />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-52">
          {children}
          {children && <DropdownMenuSeparator />}
          <DropdownMenuItem
            onClick={() =>
              change.mutate(() =>
                api.patchVoice(voice.id, { favourite: !voice.favourite })
              )
            }
          >
            <Heart className={cn(voice.favourite && "fill-current")} />
            {voice.favourite ? "Remove from favourites" : "Add to favourites"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog("rename")}>
            <TextCursorInput /> Rename
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Languages /> Language
              <span className="ml-auto text-muted-foreground">
                {langName(voice.lang)}
              </span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-40">
              <DropdownMenuRadioGroup
                value={voice.lang}
                onValueChange={(lang) =>
                  change.mutate(() =>
                    api.patchVoice(voice.id, { lang: lang as string })
                  )
                }
              >
                {langs.map((l) => (
                  <DropdownMenuRadioItem key={l} value={l} closeOnClick>
                    {langName(l)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDialog("delete")}
          >
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <NameDialog
        open={dialog === "rename"}
        onOpenChange={close}
        title="Rename voice"
        label="Voice name"
        initial={voice.name}
        action="Rename"
        pending={change.isPending}
        onSave={(name) =>
          change.mutate(() => api.patchVoice(voice.id, { name }), {
            onSuccess: () => setDialog(null),
          })
        }
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={close}
        title={`Delete ${voice.name}?`}
        description={
          isPublished(voice)
            ? `Its moods, takes and recordings go too, and apps using “${voice.id}” stop working. This can't be undone.`
            : "Its takes and recordings go too. This can't be undone."
        }
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(() => api.deleteVoice(voice.id), {
            onSuccess: () => {
              setDialog(null)
              void navigate({ to: "/", replace: true })
            },
          })
        }
      />
    </>
  )
}

/** Rename or delete one of a voice's moods (not the base voice). */
export function MoodMenu({ voice, mood }: { voice: Voice; mood: Mood }) {
  const change = useChange()
  const [dialog, setDialog] = React.useState<"rename" | "delete" | null>(null)
  const close = (o: boolean) => !o && setDialog(null)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              size="icon-sm"
              variant="ghost"
              className="text-muted-foreground"
              aria-label={`More for ${mood.name}`}
            >
              <EllipsisVertical />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => setDialog("rename")}>
            <Pencil /> Rename
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDialog("delete")}
          >
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <NameDialog
        open={dialog === "rename"}
        onOpenChange={close}
        title="Rename mood"
        label="Mood name"
        initial={mood.name}
        action="Rename"
        pending={change.isPending}
        onSave={(name) =>
          change.mutate(() => api.patchMood(voice.id, mood.id, { name }), {
            onSuccess: () => setDialog(null),
          })
        }
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={close}
        title={`Delete ${mood.name}?`}
        description={
          mood.clip
            ? `Its takes go too, and apps using “${speechId(voice, mood)}” stop working. This can't be undone.`
            : "Its takes go too. This can't be undone."
        }
        pending={change.isPending}
        onConfirm={() =>
          change.mutate(() => api.deleteMood(voice.id, mood.id), {
            onSuccess: () => setDialog(null),
          })
        }
      />
    </>
  )
}

/** Name a new mood, then go to it. */
export function NewMoodDialog({
  voice,
  open,
  onOpenChange,
  onCreated,
}: {
  voice: Voice
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (mood: Mood) => void
}) {
  const change = useChange()
  return (
    <NameDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New mood"
      label="Mood name"
      placeholder="Worried"
      action="Create"
      pending={change.isPending}
      onSave={(name) =>
        change.mutate(() => api.addMood(voice.id, name), {
          onSuccess: (v) => {
            onOpenChange(false)
            onCreated(v.moods.at(-1)!) // the newest mood is last
          },
        })
      }
    />
  )
}

/** A name to give: a new mood, or a new name for a voice or mood. */
export function NameDialog({
  open,
  onOpenChange,
  title,
  label,
  initial = "",
  placeholder,
  action,
  pending = false,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  label: string
  initial?: string
  placeholder?: string
  /** The button's label. */
  action: string
  pending?: boolean
  onSave: (name: string) => void
}) {
  const [name, setName] = React.useState(initial)
  // Start from `initial` each time it opens.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setName(initial)
  }
  const next = name.trim()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (next && next !== initial) onSave(next)
            else onOpenChange(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            aria-label={label}
            placeholder={placeholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <DialogFooter>
            <Button type="submit" disabled={!next || pending}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  pending,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  pending: boolean
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={pending} onClick={onConfirm}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const names = new Intl.DisplayNames(undefined, { type: "language" })
/** "en" → "English", in the browser's own language. */
export const langName = (code: string) => names.of(code) ?? code
