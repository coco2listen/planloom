import { cn } from "cn"

const variantCls = {
  default: "bg-card text-card-foreground",
  destructive: "border-destructive/30 bg-destructive/4 [&>svg]:text-destructive",
} as const

export function Alert({ className, variant = "default", ...props }: React.ComponentProps<"div"> & { variant?: keyof typeof variantCls }) {
  return <div data-slot="alert" role="alert" className={cn("relative w-full text-sm border has-[>svg]:grid-cols-[calc(var(--spacing)*3)_1fr] grid-cols-[0_1fr] grid gap-y-0.5 items-center [&>svg:not([class*=size-])]:size-4 rounded-lg px-3 py-2.5 has-[>svg]:gap-x-2.5", variantCls[variant], className)} {...props} />
}
export const AlertTitle = ({ className, ...props }: React.ComponentProps<"div">) => <div data-slot="alert-title" className={cn("col-start-2 line-clamp-1 min-h-4 font-medium tracking-tight", className)} {...props} />
export const AlertDescription = ({ className, ...props }: React.ComponentProps<"div">) => <div data-slot="alert-description" className={cn("text-muted-foreground col-start-2 grid justify-items-start gap-1 text-sm [&_p]:leading-relaxed", className)} {...props} />
export const AlertAction = ({ className, ...props }: React.ComponentProps<"div">) => <div data-slot="alert-action" className={cn("flex gap-1.5 max-sm:col-start-2 max-sm:mt-2 max-sm:justify-start sm:col-start-3 sm:row-start-1 sm:justify-end sm:self-center", className)} {...props} />
