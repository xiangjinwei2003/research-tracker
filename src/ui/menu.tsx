import type { ComponentProps, MouseEvent } from 'react'
import { hintAttrs, type HintProps } from './button'
import type { MenuGroups } from './menu-host'
import { overlays } from './overlays'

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
  const opener = anchor instanceof HTMLElement ? anchor : document.activeElement
  const { showMenu } = await overlays()
  el?.setAttribute('data-open', '')
  await showMenu(withChoice, {
    anchor,
    align,
    side,
    container: el?.closest('.dialog') ?? null,
    opener,
  })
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
