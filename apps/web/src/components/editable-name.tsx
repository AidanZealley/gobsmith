import * as React from "react"

export function EditableName({
  name,
  label,
  placeholder,
  autoFocus,
  onSave,
}: {
  name: string
  label: string
  placeholder: string
  autoFocus?: boolean
  onSave: (name: string) => void
}) {
  const [value, setValue] = React.useState(name)
  // Follow the saved name when it changes (it's saved, or it loaded).
  const [saved, setSaved] = React.useState(name)
  if (saved !== name) {
    setSaved(name)
    setValue(name)
  }
  return (
    <input
      aria-label={label}
      value={value}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onFocus={(e) => autoFocus && e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        const next = value.trim()
        if (next && next !== name) onSave(next)
        else setValue(name)
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur()
        if (e.key === "Escape") {
          const field = e.currentTarget
          setValue(name)
          requestAnimationFrame(() => field.blur())
        }
      }}
      className="min-w-0 flex-1 bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-foreground"
    />
  )
}
