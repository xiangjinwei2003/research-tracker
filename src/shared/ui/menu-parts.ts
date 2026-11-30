import type { ReactNode } from 'react'
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from './dropdown-menu'
import { ContextMenuItem, ContextMenuLabel, ContextMenuSeparator } from './context-menu'

/**
 * 下拉菜单与右键菜单的菜单项组件。两套组件的属性一致，同一组菜单项写一次，
 * 按传入的 MenuParts 渲染到下拉菜单或右键菜单里。
 */
export interface MenuParts {
  Item: (props: {
    children: ReactNode
    onSelect?: () => void
    disabled?: boolean
    destructive?: boolean
  }) => ReactNode
  Separator: () => ReactNode
  Label: (props: { children: ReactNode }) => ReactNode
}

export const DROPDOWN_PARTS: MenuParts = {
  Item: DropdownMenuItem,
  Separator: DropdownMenuSeparator,
  Label: DropdownMenuLabel,
}

export const CONTEXT_PARTS: MenuParts = {
  Item: ContextMenuItem,
  Separator: ContextMenuSeparator,
  Label: ContextMenuLabel,
}
