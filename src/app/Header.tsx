import {
  AppWindow,
  Archive,
  CalendarDays,
  CircleCheck,
  Download,
  Ellipsis,
  GraduationCap,
  NotebookPen,
  Timer,
  Trash2,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useStore } from '@/data/store'
import { exportJSON, importJSON } from '@/data/normalize'
import { getPersistHealth, readRawPersistItem, subscribePersistHealth } from '@/data/persist'
import { toast } from '@/shared/lib/toast'
import { cn } from '@/shared/lib/cn'
import type { AppState } from '@/data/types'
import { LOGO_URL } from '@/shared/lib/logo'
import { IN_ARTIFACT } from '@/platform/runtime'
import { useUi, type Tab } from '@/data/ui'
import { TAB_ORDER } from './tabs'
import { freePathInDownloads, getDesktop } from '@/platform/desktop'
import { currentSettings } from '@/platform/settings'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { DesktopSettingsDialog } from '@/features/settings/DesktopSettingsDialog'
import { FocusTimer } from '@/features/focus/FocusTimer'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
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
export function Header({ children, aside }: Props) {
  const tab = useUi((s) => s.tab)
  const goTo = useUi((s) => s.goTo)
  const rail = useRail()
  const replaceState = useStore((s) => s.replaceState)
  const clearAll = useStore((s) => s.clearAll)
  const undo = useStore((s) => s.undo)
  const fileRef = useRef<HTMLInputElement>(null)
  const [pendingImport, setPendingImport] = useState<AppState | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [desktopSettingsOpen, setDesktopSettingsOpen] = useState(false)
  const desktop = getDesktop()
  // 桌面版隐藏了标题栏：红绿灯在侧栏顶部那一行，那一行和顶栏用来拖动窗口。
  const hiddenTitleBar = !!desktop && !currentSettings().systemTitleBar
  useEffect(() => {
    const tell = (health: ReturnType<typeof getPersistHealth>) => {
      if (health === 'unreadable')
        toast({
          message: '本地数据无法读取，原记录未覆盖。请导出原始记录，或清空后继续。',
        })
      else if (health === 'outdated')
        toast({
          message: '数据由更新版本的页面写入，这个页面的版本较旧，改动不会保存。请刷新页面。',
          durationMs: 30_000,
        })
      else if (health === 'write-failed')
        toast({
          message: IN_ARTIFACT ? '本次改动未能写入数据文件' : '本次改动未能写入浏览器存储',
        })
    }
    tell(getPersistHealth())
    return subscribePersistHealth(tell)
  }, [])
  const onExport = () => {
    const unreadable = getPersistHealth() === 'unreadable'
    const raw = unreadable ? readRawPersistItem() : null
    const dumpRaw = unreadable && raw != null
    const body = dumpRaw
      ? raw
      : exportJSON({
          projects: useStore.getState().projects,
          sessions: useStore.getState().sessions,
          notes: useStore.getState().notes,
          analyses: useStore.getState().analyses,
          version: useStore.getState().version,
        })
    const base = `${dumpRaw ? 'research-tracker-unreadable' : 'research-tracker'}-${new Date().toISOString().slice(0, 10)}`
    const desktop = getDesktop()
    if (desktop) {
      // Artifact 里 <a download> 不起作用，桌面版直接写到下载文件夹。
      void freePathInDownloads(desktop.fs, base, '.json')
        .then(async ({ path, name }) => {
          await desktop.fs.writeFile(path, body, 'utf8')
          toast({
            message: `已导出到下载文件夹：${name}`,
            action: {
              label: '在访达中显示',
              onClick: () =>
                void desktop.shell
                  .showItemInFolder(path)
                  .catch((err: unknown) =>
                    toast({ message: `没有打开访达：${(err as Error).message ?? String(err)}` }),
                  ),
            },
          })
        })
        .catch((error: unknown) => toast({ message: `导出失败：${(error as Error).message}` }))
      return
    }
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${base}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast({
      message: dumpRaw ? '已导出无法解析的原始记录' : '已导出 JSON 备份',
    })
  }
  const onImport = async (file: File) => {
    try {
      setPendingImport(importJSON(await file.text()))
    } catch (error) {
      toast({ message: `导入失败：${(error as Error).message}` })
    }
  }
  const applyImport = (state: AppState) => {
    const token = replaceState(state)
    toast({
      message: `已导入 ${state.projects.length} 个项目`,
      action: { label: '撤销', onClick: () => undo(token) },
    })
  }
  const onClear = () => {
    const state = useStore.getState()
    if (
      getPersistHealth() !== 'unreadable' &&
      !state.projects.length &&
      !state.sessions.length &&
      !state.notes.length &&
      !state.activeTimer
    ) {
      toast({ message: '当前没有任何数据' })
      return
    }
    setConfirmClear(true)
  }
  const applyClear = () => {
    const token = clearAll()
    toast({
      message: '已清空全部数据',
      action: { label: '撤销', onClick: () => undo(token) },
    })
  }

  const dataMenu = (
    <DropdownMenuContent align="start">
      <DropdownMenuItem onSelect={onExport}>
        <Download />
        导出 JSON 备份
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
        <Upload />
        从文件导入
      </DropdownMenuItem>
      {desktop ? (
        <DropdownMenuItem onSelect={() => setDesktopSettingsOpen(true)}>
          <AppWindow />
          桌面应用设置
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
      <DropdownMenuItem destructive onSelect={onClear}>
        <Trash2 />
        清空全部数据
      </DropdownMenuItem>
    </DropdownMenuContent>
  )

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
            <DropdownMenu>
              <RailTip rail={rail} label="数据管理">
                <DropdownMenuTrigger
                  className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-hover"
                  aria-label="数据管理"
                >
                  <Ellipsis size={18} />
                </DropdownMenuTrigger>
              </RailTip>
              {dataMenu}
            </DropdownMenu>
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
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-hover"
                    aria-label="数据管理"
                  >
                    <Ellipsis size={17} />
                  </DropdownMenuTrigger>
                  {dataMenu}
                </DropdownMenu>
              </div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void onImport(file)
                e.target.value = ''
              }}
            />
          </div>
        </header>
        {children}
      </div>
      {aside}
      <ConfirmDialog
        open={pendingImport !== null}
        onOpenChange={(open) => {
          if (!open) setPendingImport(null)
        }}
        title={`导入 ${pendingImport?.projects.length ?? 0} 个项目`}
        description="导入的数据将替换当前全部数据，可在通知里撤销。"
        confirmLabel="导入"
        onConfirm={() => {
          if (pendingImport) applyImport(pendingImport)
        }}
      />
      {desktop ? (
        <DesktopSettingsDialog open={desktopSettingsOpen} onOpenChange={setDesktopSettingsOpen} />
      ) : null}
      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="清空全部数据"
        description="项目、待办、笔记、专注记录与正在进行的计时都会清空，可在通知里撤销。"
        confirmLabel="清空"
        destructive
        onConfirm={applyClear}
      />
    </div>
  )
}
