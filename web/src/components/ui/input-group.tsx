import * as React from "react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const InputGroup = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div data-slot="input-group" role="group" className={cn("group/input-group relative flex h-8 w-full min-w-0 items-center rounded-lg border border-input transition-colors outline-none has-disabled:bg-input/50 has-disabled:opacity-50 has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-3 has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50 has-[[data-slot][aria-invalid=true]]:border-destructive has-[>[data-align=inline-end]]:[&>input]:pr-1.5 has-[>[data-align=inline-start]]:[&>input]:pl-1.5", className)} {...props} />
)

const alignCls = {
  "inline-start": "order-first pl-2 has-[>button]:ml-[-0.3rem]",
  "inline-end": "order-last pr-2 has-[>button]:mr-[-0.3rem]",
  "block-start": "order-first w-full justify-start px-2.5 pt-2",
  "block-end": "order-last w-full justify-start px-2.5 pb-2",
} as const

export const InputGroupAddon = ({ className, align = "inline-start", ...props }: React.ComponentProps<"div"> & { align?: keyof typeof alignCls }) => (
  <div role="group" data-slot="input-group-addon" data-align={align}
    className={cn("flex h-auto cursor-text items-center justify-center gap-2 py-1.5 text-sm font-medium text-muted-foreground select-none [&>svg:not([class*='size-'])]:size-4", alignCls[align], className)}
    onClick={e => { if (!(e.target as HTMLElement).closest("button")) e.currentTarget.parentElement?.querySelector("input")?.focus() }}
    {...props} />
)

const btnSizeCls = { xs: "h-6 gap-1 rounded-[calc(var(--radius)-3px)] px-1.5 [&>svg:not([class*='size-'])]:size-3.5", sm: "", "icon-xs": "size-6 rounded-[calc(var(--radius)-3px)] p-0", "icon-sm": "size-8 p-0" } as const

export const InputGroupButton = ({ className, type = "button", variant = "ghost", size = "xs", ...props }: Omit<React.ComponentProps<typeof Button>, "size"> & { size?: keyof typeof btnSizeCls }) => (
  <Button type={type} data-size={size} variant={variant} className={cn("flex items-center gap-2 text-sm shadow-none", btnSizeCls[size], className)} {...props} />
)
export const InputGroupText = ({ className, ...props }: React.ComponentProps<"span">) => (
  <span className={cn("flex items-center gap-2 text-sm text-muted-foreground [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4", className)} {...props} />
)
export const InputGroupInput = ({ className, ...props }: React.ComponentProps<"input">) => (
  <Input data-slot="input-group-control" className={cn("flex-1 rounded-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent aria-invalid:ring-0", className)} {...props} />
)
