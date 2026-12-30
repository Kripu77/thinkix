import * as React from "react"

import { cn } from "../../lib/utils"

export function Badge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center rounded-full border border-edge bg-card px-2 py-0.5 text-xs font-medium whitespace-nowrap text-foreground",
        className
      )}
      {...props}
    />
  )
}
