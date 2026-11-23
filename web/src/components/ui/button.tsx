import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva("", {
  variants: {
    variant: {
      default: "button-primary",
      outline: "button-secondary",
      ghost: "button-secondary",
      destructive: "button-danger",
      "pill-primary": "button-primary button-pill",
      "pill-neutral": "button-secondary button-pill button-pill-neutral",
      "pill-warning": "button-secondary button-pill button-pill-neutral button-pill-warning",
    },
    size: {
      default: "",
      sm: "",
      "icon-sm": "size-7 p-0",
    },
  },
  defaultVariants: { variant: "default", size: "default" },
})

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
