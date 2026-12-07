import * as React from "react"
import { cn } from "cn"
import { DayPicker, getDefaultClassNames, type DayButton, type Locale } from "react-day-picker"
import { Button, buttonVariants } from "@/components/ui/button"
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

function Calendar({
  className, classNames, showOutsideDays = true, captionLayout = "label",
  buttonVariant = "ghost", locale, formatters, components, ...props
}: React.ComponentProps<typeof DayPicker> & { buttonVariant?: React.ComponentProps<typeof Button>["variant"] }) {
  const d = getDefaultClassNames()
  const navBtn = cn(buttonVariants({ variant: buttonVariant }), "size-(--cell-size) p-0 select-none aria-disabled:opacity-50")
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      captionLayout={captionLayout}
      locale={locale}
      className={cn("group/calendar bg-background p-2 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(7)]", className)}
      formatters={{ formatMonthDropdown: date => date.toLocaleString(locale?.code, { month: "short" }), ...formatters }}
      classNames={{
        root: cn("w-fit", d.root),
        months: cn("relative flex flex-col gap-4 md:flex-row", d.months),
        month: cn("flex w-full flex-col gap-4", d.month),
        nav: cn("absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1", d.nav),
        button_previous: cn(navBtn, d.button_previous),
        button_next: cn(navBtn, d.button_next),
        month_caption: cn("flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)", d.month_caption),
        dropdowns: cn("flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium", d.dropdowns),
        dropdown_root: cn("relative rounded-(--cell-radius)", d.dropdown_root),
        dropdown: cn("absolute inset-0 bg-card opacity-0", d.dropdown),
        caption_label: cn("font-medium select-none text-sm", captionLayout !== "label" && "flex items-center gap-1 rounded-(--cell-radius) [&>svg]:size-3.5 [&>svg]:text-muted-foreground", d.caption_label),
        month_grid: cn("w-full border-collapse", d.month_grid),
        weekdays: cn("flex", d.weekdays),
        weekday: cn("flex-1 rounded-(--cell-radius) text-[0.8rem] font-normal text-muted-foreground select-none", d.weekday),
        week: cn("mt-2 flex w-full", d.week),
        day: cn("group/day relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center select-none", d.day),
        today: cn("rounded-(--cell-radius) bg-muted text-foreground", d.today),
        outside: cn("text-muted-foreground aria-selected:text-muted-foreground", d.outside),
        disabled: cn("text-muted-foreground opacity-50", d.disabled),
        hidden: cn("invisible", d.hidden),
        ...classNames,
      }}
      components={{
        Root: ({ className, rootRef, ...p }) => <div data-slot="calendar" ref={rootRef} className={cn(className)} {...p} />,
        Chevron: ({ className, orientation, ...p }) => orientation === "left"
          ? <ChevronLeftIcon className={cn("size-4", className)} {...p} />
          : orientation === "right" ? <ChevronRightIcon className={cn("size-4", className)} {...p} />
          : <ChevronDownIcon className={cn("size-4", className)} {...p} />,
        DayButton: p => <CalendarDayButton locale={locale} {...p} />,
        ...components,
      }}
      {...props}
    />
  )
}

function CalendarDayButton({ className, day, modifiers, locale, ...props }: React.ComponentProps<typeof DayButton> & { locale?: Partial<Locale> }) {
  const ref = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => { if (modifiers.focused) ref.current?.focus() }, [modifiers.focused])
  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon-sm"
      data-day={day.date.toLocaleDateString(locale?.code)}
      data-selected-single={modifiers.selected && !modifiers.range_start && !modifiers.range_end && !modifiers.range_middle}
      className={cn(
        "relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 border-0 leading-none font-normal group-data-[focused=true]/day:ring-[3px] group-data-[focused=true]/day:ring-ring/50 data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground",
        getDefaultClassNames().day,
        className
      )}
      {...props}
    />
  )
}

export { Calendar, CalendarDayButton }
