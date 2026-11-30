import { DropdownMenu as Radix } from 'radix-ui'
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'
import { menuContentClass, menuItemClass, menuLabelClass, menuSeparatorClass } from './menu-styles'

export function DropdownMenu(props: ComponentPropsWithoutRef<typeof Radix.Root>) {
  return <Radix.Root {...props} />
}

export const DropdownMenuTrigger = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof Radix.Trigger>
>(function DropdownMenuTrigger(props, ref) {
  return <Radix.Trigger ref={ref} {...props} />
})

export function DropdownMenuContent({
  children,
  align = 'end',
  className,
  onCloseAutoFocus,
}: {
  children: ReactNode
  align?: 'start' | 'center' | 'end'
  className?: string
  /** 菜单关闭后的焦点归还；从菜单项打开弹层时在这里取消归还，再打开弹层。 */
  onCloseAutoFocus?: (e: Event) => void
}) {
  return (
    <Radix.Portal>
      <Radix.Content
        align={align}
        onCloseAutoFocus={onCloseAutoFocus}
        sideOffset={4}
        data-slot="dropdown-menu-content"
        className={cn(
          menuContentClass,
          'origin-(--radix-dropdown-menu-content-transform-origin)',
          className,
        )}
      >
        {children}
      </Radix.Content>
    </Radix.Portal>
  )
}

export function DropdownMenuItem({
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
      data-slot="dropdown-menu-item"
      className={menuItemClass(destructive)}
    >
      {children}
    </Radix.Item>
  )
}

export function DropdownMenuLabel({ children }: { children: ReactNode }) {
  return <Radix.Label className={menuLabelClass}>{children}</Radix.Label>
}

export function DropdownMenuSeparator() {
  return <Radix.Separator className={menuSeparatorClass} />
}
