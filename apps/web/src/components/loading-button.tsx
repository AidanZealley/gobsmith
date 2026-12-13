import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

/** A button that swaps its content for a spinner while its work runs, keeping its size. */
export function LoadingButton({
  isLoading,
  children,
  disabled,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { isLoading: boolean }) {
  return (
    <Button
      className={cn("relative", className)}
      disabled={disabled || isLoading}
      {...props}
    >
      <span
        className={cn(
          "inline-flex items-center gap-1.5",
          isLoading && "opacity-0"
        )}
      >
        {children}
      </span>
      {isLoading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      )}
    </Button>
  )
}
