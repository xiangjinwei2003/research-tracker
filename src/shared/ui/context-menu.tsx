import { ContextMenu as Radix } from 'radix-ui'
import { Check } from 'lucide-react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'
import {
  menuContentClass,
  menuItemClass,
  menuLabelClass,
  menuSeparatorClass,
  menuCheckboxItemClass,
} from './menu-styles'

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
          menuContentClass,
          'origin-(--radix-context-menu-content-transform-origin)',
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
      className={menuItemClass(destructive)}
    >
      {children}
    </Radix.Item>
  )
}

export function ContextMenuLabel({ children }: { children: ReactNode }) {
  return <Radix.Label className={menuLabelClass}>{children}</Radix.Label>
}

export function ContextMenuSeparator() {
  return <Radix.Separator className={menuSeparatorClass} />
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
      className={menuCheckboxItemClass}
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
