import type { ComponentType, ReactNode } from 'react'
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  createMenuController,
} from '@ui-sdk/react/menu'
import { Check } from 'lucide-react'
import { create } from 'zustand'
import { cn } from '@/lib/cn'

export type IconType = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>

export interface MenuEntry {
  label: string
  icon?: IconType
  /** 图标位置的自定义内容，例如颜色圆点。 */
  mark?: ReactNode
  shortcut?: string
  /** 可勾选的选项传 true 或 false，动作不传。 */
  checked?: boolean
  disabled?: boolean
  danger?: boolean
  /** 菜单关闭之后执行，所以可以直接打开对话框或日期弹层。 */
  onSelect: () => void
}

type Maybe<T> = T | false | null | undefined

/** 菜单内容按组给出，组与组之间有一条线。 */
export type MenuGroups = Maybe<{ heading?: string; items: Maybe<MenuEntry>[] }>[]

interface Placement {
  align: 'start' | 'end'
  side: 'bottom' | 'top' | 'right'
  /** 从对话框里打开时放进对话框，对话框以外的内容不能操作。 */
  container: Element | null
  /** 菜单关闭后焦点回到的元素：打开它的按钮，右键菜单则是打开前的焦点。 */
  opener: Element | null
}

const controller = createMenuController<MenuGroups>()
const usePlacement = create<Placement>()(() => ({
  align: 'end',
  side: 'bottom',
  container: null,
  opener: null,
}))

/** 打开菜单，关闭后完成。 */
export async function showMenu(
  groups: MenuGroups,
  { anchor, ...placement }: Placement & { anchor: HTMLElement | { x: number; y: number } },
): Promise<void> {
  usePlacement.setState(placement)
  await controller.open({ payload: groups, anchor })
}

/** 全局唯一的菜单。 */
export function MenuHost() {
  const { align, side, container, opener } = usePlacement()
  return (
    <Menu controller={controller} presentation="auto">
      <MenuContent<MenuGroups>
        className="menu"
        align={align}
        side={side}
        sideOffset={4}
        container={container}
        finalFocus={() => (opener instanceof HTMLElement ? opener : null)}
      >
        {({ payload }) => (payload ? <MenuBody groups={payload} /> : null)}
      </MenuContent>
    </Menu>
  )
}

function MenuBody({ groups }: { groups: MenuGroups }) {
  return groups.map((group, g) => {
    if (!group) return null
    const items = group.items.filter((item) => !!item)
    if (!items.length) return null
    // 一组里只要有一项能勾选，其余各项也留出勾选的位置。
    const checkable = items.some((item) => item.checked !== undefined)
    return (
      <MenuGroup key={g}>
        {group.heading ? (
          <MenuGroupLabel className="menu-heading">{group.heading}</MenuGroupLabel>
        ) : null}
        {items.map((item, i) => (
          <MenuItem
            key={i}
            value={`${g}.${i}`}
            label={item.label}
            disabled={item.disabled}
            destructive={item.danger}
            onSelect={item.onSelect}
            className="menu-item"
          >
            {item.icon ? <item.icon aria-hidden /> : null}
            {item.mark ? <span className="menu-mark">{item.mark}</span> : null}
            <span className="min-w-0 truncate">{item.label}</span>
            {item.shortcut ? <span className="menu-key">{item.shortcut}</span> : null}
            {checkable ? (
              <Check aria-hidden className={cn('ml-auto', !item.checked && 'invisible')} />
            ) : null}
          </MenuItem>
        ))}
      </MenuGroup>
    )
  })
}
