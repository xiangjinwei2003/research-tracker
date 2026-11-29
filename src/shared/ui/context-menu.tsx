import { ContextMenu as Radix } from 'radix-ui'
import { Check } from 'lucide-react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'

/** 右键菜单，外观与 DropdownMenu 一致。 */
export function ContextMenu(props: ComponentPropsWithoutRef<typeof Radix.Root>) {
  return <Radix.Root {...props} />
}

export function ContextMenuTrigger(props: ComponentPropsWithoutRef<typeof Radix.Trigger>) {
  return <Radix.Trigger {...props} />
}

export function ContextMenuContent({
  children,
  className,
  onCloseAutoFocus,
}: {
  children: ReactNode
  className?: string
  onCloseAutoFocus?: (e: Event) => void
}) {
  return (
    <Radix.Portal>
      <Radix.Content
        onCloseAutoFocus={onCloseAutoFocus}
        data-slot="context-menu-content"
        className={cn(
          'z-50 min-w-[11rem] origin-(--radix-context-menu-content-transform-origin) overflow-hidden rounded-lg border-[0.5px] border-border bg-popover p-1 text-popover-foreground shadow-popover',
          'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          className,
        )}
      >
        {children}
      </Radix.Content>
    </Radix.Portal>
  )
}

export function ContextMenuItem({
  children,
  onSelect,
  destructive,
  disabled,
}: {
  children: ReactNode
  onSelect?: () => void
  destructive?: boolean
  disabled?: boolean
}) {
  return (
    <Radix.Item
      disabled={disabled}
      onSelect={onSelect}
      data-slot="context-menu-item"
      className={cn(
        "relative flex cursor-default select-none items-center gap-2 rounded-[5px] px-2 py-1.5 text-sm outline-hidden transition-colors [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        destructive
          ? 'text-destructive data-[highlighted]:bg-destructive data-[highlighted]:text-white [&_svg:not([class*=text-])]:text-current'
          : 'data-[highlighted]:bg-primary data-[highlighted]:text-primary-foreground [&_svg:not([class*=text-])]:text-muted-foreground data-[highlighted]:[&_svg]:text-current',
      )}
    >
      {children}
    </Radix.Item>
  )
}

export function ContextMenuLabel({ children }: { children: ReactNode }) {
  return (
    <Radix.Label className="px-2 pb-1 pt-1.5 text-xs font-medium text-muted-foreground">
      {children}
    </Radix.Label>
  )
}

export function ContextMenuSeparator() {
  return <Radix.Separator className="-mx-1 my-1 border-t-[0.5px] border-border" />
}

/** 可勾选的菜单项。选中后菜单保持打开，便于连续勾选。 */
export function ContextMenuCheckboxItem({
  children,
  checked,
  onCheckedChange,
}: {
  children: ReactNode
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <Radix.CheckboxItem
      checked={checked}
      onCheckedChange={onCheckedChange}
      onSelect={(e) => e.preventDefault()}
      data-slot="context-menu-checkbox-item"
      className="relative flex cursor-default select-none items-center gap-2 rounded-[5px] px-2 py-1.5 text-sm outline-hidden transition-colors data-[highlighted]:bg-primary data-[highlighted]:text-primary-foreground"
    >
      <span className="flex size-4 shrink-0 items-center justify-center">
        <Radix.ItemIndicator>
          <Check className="size-4" />
        </Radix.ItemIndicator>
      </span>
      {children}
    </Radix.CheckboxItem>
  )
}
