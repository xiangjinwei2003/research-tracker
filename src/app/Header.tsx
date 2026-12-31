import {
  Archive,
  CalendarDays,
  CircleCheck,
  Ellipsis,
  GraduationCap,
  NotebookPen,
  Timer,
} from 'lucide-react'
import { type ReactNode } from 'react'
import { useUi, type Tab } from '@/data/ui'
import { cn } from '@/shared/lib/cn'
import { LOGO_URL } from '@/shared/lib/logo'
import { getDesktop } from '@/platform/desktop'
import { currentSettings } from '@/platform/settings'
import { FocusTimer } from '@/features/focus/FocusTimer'
import { DataMenu } from '@/features/settings/DataMenu'
import { DropdownMenuTrigger } from '@/shared/ui/dropdown-menu'
import { TAB_ORDER } from './tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { IconButton } from '@/shared/components/IconButton'

interface Props {
  children: ReactNode
  /** 主区右侧的一栏（固定的笔记），只在宽窗口显示。 */
  aside?: ReactNode
}
// 导航图标各有固定颜色，用于区分分区；其余界面保持灰阶。
const TABS = [
  { id: 'dashboard', label: '任务', icon: CircleCheck, tint: 'text-ring' },
  { id: 'notes', label: '笔记', icon: NotebookPen, tint: 'text-cyan-11' },
  { id: 'timeline', label: '日历', icon: CalendarDays, tint: 'text-purple-11' },
  { id: 'review', label: '专注回顾', icon: Timer, tint: 'text-success' },
  { id: 'phd', label: '博士申请', icon: GraduationCap, tint: 'text-pink-11' },
  { id: 'archived', label: '归档', icon: Archive, tint: 'text-muted-foreground' },
] satisfies { id: Tab; label: string; icon: typeof Archive; tint: string }[]
/** 当前运行环境里出现的分区，顺序与数字快捷键一致。 */
const NAV = TAB_ORDER.map((id) => TABS.find((t) => t.id === id)!)

/** 侧栏按钮右侧的提示：分区名与快捷键。 */
function RailTip({
  label,
  shortcut,
  children,
}: {
  label: string
  shortcut: string
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {label}
        <span className="ml-2 tabular-nums text-muted-foreground">{shortcut}</span>
      </TooltipContent>
    </Tooltip>
  )
}

/** 外壳：左侧导航（只有图标）、窄屏顶栏、主区与右侧笔记栏。 */
export function Header({ children, aside }: Props) {
  const tab = useUi((s) => s.tab)
  const goTo = useUi((s) => s.goTo)
  const desktop = getDesktop()
  // 桌面版隐藏了标题栏：红绿灯在侧栏顶部那一行，那一行和顶栏用来拖动窗口。
  const hiddenTitleBar = !!desktop && !currentSettings().systemTitleBar

  return (
    <div className="app-shell">
      <aside className="app-sidebar z-40 bg-sidebar">
        {hiddenTitleBar ? (
          <div className="app-drag h-12 shrink-0" />
        ) : (
          <div className="flex h-12 shrink-0 items-center justify-center">
            <img src={LOGO_URL} alt="" className="size-6" />
          </div>
        )}
        <nav className="flex flex-col items-center gap-2 px-3 pt-3" aria-label="主导航">
          {NAV.map(({ id, label, icon: Icon, tint }, index) => (
            <RailTip key={id} label={label} shortcut={String(index + 1)}>
              <button
                type="button"
                onClick={() => goTo(id)}
                aria-current={tab === id ? 'page' : undefined}
                aria-label={label}
                aria-keyshortcuts={String(index + 1)}
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors focus-ring',
                  tab === id ? 'bg-selected' : 'hover:bg-hover',
                )}
              >
                <Icon strokeWidth={2} aria-hidden className={cn('size-5', tint)} />
              </button>
            </RailTip>
          ))}
        </nav>
        <div className="mt-auto shrink-0 px-3 pb-3 pt-2">
          <div className="flex justify-center">
            <DataMenu
              trigger={
                <DropdownMenuTrigger asChild>
                  <IconButton label="数据管理" side="right" className="size-10 rounded-lg">
                    <Ellipsis size={18} />
                  </IconButton>
                </DropdownMenuTrigger>
              }
            />
          </div>
        </div>
      </aside>
      <div className="app-main" data-app-main>
        <header className={cn('sticky top-0 z-30 bg-background', desktop && 'app-drag')}>
          <div className="flex min-h-12 min-w-0 max-w-full flex-wrap items-center gap-2 px-4 py-1.5 sm:px-6">
            <div className="flex items-center gap-2 md:hidden">
              <img src={LOGO_URL} alt="" className="size-6" />
            </div>
            <nav className="order-3 flex w-full gap-1 md:hidden" aria-label="主导航">
              {NAV.map(({ id, label, icon: Icon, tint }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => goTo(id)}
                  aria-label={label}
                  aria-current={tab === id ? 'page' : undefined}
                  className={cn(
                    'flex h-8 min-w-fit flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm',
                    tab === id
                      ? 'bg-selected font-medium text-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  <Icon size={15} className={tint} />
                  <span className="max-[380px]:hidden">{label}</span>
                </button>
              ))}
            </nav>
            <div className="ml-auto flex min-w-0 max-w-full items-center justify-end gap-1">
              <FocusTimer />
              <div className="md:hidden">
                <DataMenu
                  trigger={
                    <DropdownMenuTrigger asChild>
                      <IconButton label="数据管理" className="size-8">
                        <Ellipsis size={17} />
                      </IconButton>
                    </DropdownMenuTrigger>
                  }
                />
              </div>
            </div>
          </div>
        </header>
        {children}
      </div>
      {aside}
    </div>
  )
}
