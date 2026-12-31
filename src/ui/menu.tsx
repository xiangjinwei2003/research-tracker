import { type ComponentProps, type ComponentType, type MouseEvent, type ReactNode } from 'react'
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
import { hintAttrs, type HintProps } from './button'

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
}

const controller = createMenuController<MenuGroups>()
const usePlacement = create<Placement>()(() => ({ align: 'end', side: 'bottom', container: null }))
/** 菜单关闭后焦点回到的元素：打开它的按钮，右键菜单则是打开前的焦点。 */
let opener: Element | null = null

interface OpenMenuOptions {
  /** 菜单对齐的元素，或指针位置。 */
  anchor: HTMLElement | { x: number; y: number }
  align?: 'start' | 'end'
  side?: 'bottom' | 'top' | 'right'
  /** 菜单打开期间带上 data-open 的元素，默认是 anchor。右键菜单传所在的行。 */
  owner?: HTMLElement
}

/** 打开菜单。全应用共用一个菜单，列表里的每一行只需要调用它。 */
export async function openMenu(
  groups: MenuGroups,
  { anchor, align = 'end', side = 'bottom', owner }: OpenMenuOptions,
): Promise<void> {
  const el = owner ?? (anchor instanceof HTMLElement ? anchor : null)
  let chosen: (() => void) | null = null
  const withChoice = groups.map(
    (group) =>
      group && {
        ...group,
        items: group.items.map(
          (item) => item && { ...item, onSelect: () => void (chosen = item.onSelect) },
        ),
      },
  )
  opener = anchor instanceof HTMLElement ? anchor : document.activeElement
  el?.setAttribute('data-open', '')
  usePlacement.setState({ align, side, container: el?.closest('.dialog') ?? null })
  await controller.open({ payload: withChoice, anchor })
  el?.removeAttribute('data-open')
  ;(chosen as (() => void) | null)?.()
}

/** 右键菜单：在指针处打开，键盘触发（Shift+F10）时对齐这一行。 */
export function openContextMenu(event: MouseEvent<HTMLElement>, groups: MenuGroups): void {
  // 文字输入框里保留系统菜单。
  if ((event.target as HTMLElement).closest('input, textarea, [contenteditable]')) return
  event.preventDefault()
  event.stopPropagation()
  const row = event.currentTarget
  const byPointer = event.clientX > 0 || event.clientY > 0
  void openMenu(groups, {
    anchor: byPointer ? { x: event.clientX, y: event.clientY } : row,
    align: 'start',
    owner: row,
  })
}

/** 全局唯一的菜单，在 UiHosts 里放一次。 */
export function MenuHost() {
  const { align, side, container } = usePlacement()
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

interface MenuButtonProps extends Omit<ComponentProps<'button'>, 'title'>, HintProps {
  label: string
  /** 点击时才生成，内容总是最新的。参数是这个按钮，可以接着作为月历的锚点。 */
  items: (button: HTMLElement) => MenuGroups
  align?: 'start' | 'end'
  side?: 'bottom' | 'top' | 'right'
  /** 有文字的按钮不需要提示。 */
  hint?: boolean
}

/** 点击打开菜单的按钮，默认是图标按钮的外观。 */
export function MenuButton({
  label,
  items,
  align,
  side,
  shortcut,
  hintSide,
  hint = true,
  className = 'btn btn-icon',
  ...props
}: MenuButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="menu"
      {...(hint ? hintAttrs(label, { shortcut, hintSide }) : {})}
      className={className}
      {...props}
      onClick={(e) => {
        e.stopPropagation()
        void openMenu(items(e.currentTarget), { anchor: e.currentTarget, align, side })
      }}
    />
  )
}
