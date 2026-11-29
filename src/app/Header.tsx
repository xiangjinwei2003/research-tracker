import {
  Archive,
  CalendarDays,
  CircleCheck,
  Ellipsis,
  GraduationCap,
  NotebookPen,
  Timer,
} from 'lucide-react'
import { useSyncExternalStore, type ReactNode } from 'react'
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

/** 侧栏只显示图标的宽度区间，与 index.css 里 --sidebar-w 为 68px 的区间一致。 */
const RAIL_QUERY = '(min-width: 48rem) and (max-width: 68.74rem)'

function subscribeRail(onChange: () => void): () => void {
  const query = window.matchMedia(RAIL_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** 侧栏是否只显示图标。只有图标时，悬停显示分区名与快捷键；有文字时不显示。 */
function useRail(): boolean {
  return useSyncExternalStore(
    subscribeRail,
    () => window.matchMedia(RAIL_QUERY).matches,
    () => false,
  )
}

/** 只有图标时给侧栏按钮加上右侧的提示；有文字时原样返回。 */
function RailTip({
  rail,
  label,
  shortcut,
  children,
}: {
  rail: boolean
  label: string
  shortcut?: string
  children: ReactNode
}) {
  if (!rail) return <>{children}</>
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {label}
        {shortcut ? (
          <span className="ml-2 tabular-nums text-muted-foreground">{shortcut}</span>
        ) : null}
      </TooltipContent>
    </Tooltip>
  )
}

/** 外壳：左侧导航（宽窗口带文字，中等宽度只有图标）、窄屏顶栏、主区与右侧笔记栏。 */
export function Header({ children, aside }: Props) {
  const tab = useUi((s) => s.tab)
  const goTo = useUi((s) => s.goTo)
  const rail = useRail()
  const desktop = getDesktop()
  // 桌面版隐藏了标题栏：红绿灯在侧栏顶部那一行，那一行和顶栏用来拖动窗口。
  const hiddenTitleBar = !!desktop && !currentSettings().systemTitleBar

  return (
    <div className="app-shell">
      <aside className="app-sidebar z-40 bg-sidebar">
        {hiddenTitleBar ? (
          <div className="app-drag h-12 shrink-0" />
        ) : (
          <div className="flex h-12 shrink-0 items-center gap-2.5 px-5 max-[68.74rem]:justify-center max-[68.74rem]:px-0">
            <img src={LOGO_URL} alt="" className="size-6 rounded-md" />
            <span className="hidden truncate text-sm font-semibold text-secondary-foreground min-[68.75rem]:block">
              Research Tracker
            </span>
          </div>
        )}
        <nav
          className="flex flex-col items-center gap-2 px-3 pt-3 min-[68.75rem]:items-stretch min-[68.75rem]:gap-0.5"
          aria-label="主导航"
        >
          {NAV.map(({ id, label, icon: Icon, tint }, index) => (
            <RailTip key={id} rail={rail} label={label} shortcut={String(index + 1)}>
              <button
                type="button"
                onClick={() => goTo(id)}
                aria-current={tab === id ? 'page' : undefined}
                aria-label={label}
                aria-keyshortcuts={String(index + 1)}
                className={cn(
                  // 只有图标时是 40px 的方块，图标 20px；有文字时是 36px 高的整行。
                  'flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  'min-[68.75rem]:h-9 min-[68.75rem]:w-full min-[68.75rem]:justify-start min-[68.75rem]:gap-3 min-[68.75rem]:px-3 min-[68.75rem]:text-sm',
                  tab === id
                    ? 'bg-selected font-medium text-foreground'
                    : 'text-secondary-foreground hover:bg-hover',
                )}
              >
                <Icon
                  strokeWidth={2}
                  aria-hidden
                  className={cn('size-5 min-[68.75rem]:size-[18px]', tint)}
                />
                <span className="hidden min-[68.75rem]:inline">{label}</span>
              </button>
            </RailTip>
          ))}
        </nav>
        <div className="mt-auto shrink-0 px-3 pb-3 pt-2">
          <div className="flex items-center max-[68.74rem]:justify-center">
            <DataMenu
              trigger={
                <RailTip rail={rail} label="数据管理">
                  <DropdownMenuTrigger
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-hover"
                    aria-label="数据管理"
                  >
                    <Ellipsis size={18} />
                  </DropdownMenuTrigger>
                </RailTip>
              }
            />
          </div>
        </div>
      </aside>
      <div className="app-main" data-app-main>
        <header
          className={cn(
            'sticky top-0 z-30 bg-background/85 backdrop-blur-md',
            desktop && 'app-drag',
          )}
        >
          <div className="flex min-h-12 min-w-0 max-w-full flex-wrap items-center gap-2 px-4 py-1.5 sm:px-6">
            <div className="flex items-center gap-2 md:hidden">
              <img src={LOGO_URL} alt="" className="size-6 rounded-md" />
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
                    'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md text-xs',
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
                    <DropdownMenuTrigger
                      className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-hover"
                      aria-label="数据管理"
                    >
                      <Ellipsis size={17} />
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
