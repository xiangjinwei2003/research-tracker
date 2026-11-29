import { cn } from '@/shared/lib/cn'

/**
 * 下拉菜单与右键菜单共用的样式，只在这里写一份。
 * 外框圆角 8px、内边距 4px、边框 0.5px，菜单项圆角取 4px，与外框同心。
 */
export const menuContentClass = cn(
  'z-50 min-w-[12rem] overflow-hidden rounded-lg border-[0.5px] border-border bg-popover p-1 text-popover-foreground shadow-popover',
  'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
)

const itemBase =
  "relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[disabled]:pointer-events-none data-[disabled]:opacity-50"

/** 菜单项。危险项高亮时用 red 9 实色底配白字（red 11 配白字对比度只有约 2:1）。 */
export function menuItemClass(destructive = false): string {
  return cn(
    itemBase,
    destructive
      ? 'text-destructive data-[highlighted]:bg-red-9 data-[highlighted]:text-primary-foreground [&_svg:not([class*=text-])]:text-current'
      : 'data-[highlighted]:bg-primary data-[highlighted]:text-primary-foreground [&_svg:not([class*=text-])]:text-muted-foreground data-[highlighted]:[&_svg]:text-current',
  )
}

export const menuCheckboxItemClass = cn(
  itemBase,
  'data-[highlighted]:bg-primary data-[highlighted]:text-primary-foreground',
)

export const menuLabelClass = 'px-2 pb-1 pt-1.5 text-xs font-medium text-muted-foreground'

export const menuSeparatorClass = '-mx-1 my-1 border-t-[0.5px] border-border'
