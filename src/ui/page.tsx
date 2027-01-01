import { createContext, useContext, useId, type CSSProperties, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { createPreference, usePreference } from '@/lib/preference'
import { Collapse } from './collapse'

/** 每个页面标题行右侧都有的内容（计时状态），由外壳提供。 */
export const PageAccessory = createContext<ReactNode>(null)

interface PageProps {
  title: ReactNode
  /** 标题下一行：日期、数量。 */
  meta?: ReactNode
  /** 标题行右侧。最多放三个，其余放进更多菜单。 */
  actions?: ReactNode
  /** 浮在底部的主操作。 */
  dock?: ReactNode
  /** 主操作只在窄窗口显示，宽窗口已有别的入口。 */
  dockCompact?: boolean
  /** 内容的最大宽度，默认 1056px。 */
  width?: number
  className?: string
  children: ReactNode
}

/** 一个页面：标题行、内容、底部主操作。 */
export function Page({
  title,
  meta,
  actions,
  dock,
  dockCompact = false,
  width,
  className,
  children,
}: PageProps) {
  const accessory = useContext(PageAccessory)
  return (
    <main className="page">
      <div
        className="page-inner"
        style={width ? ({ '--page-w': `${width}px` } as CSSProperties) : undefined}
      >
        <header className="page-header">
          <div className="min-w-0">
            <h1>{title}</h1>
            {meta ? <div className="page-meta">{meta}</div> : null}
          </div>
          <div className="actions">
            {accessory}
            {actions}
          </div>
        </header>
        <div className={cn('min-w-0', className)}>{children}</div>
        {dock ? <div className={cn('dock', dockCompact && 'dock-compact')}>{dock}</div> : null}
      </div>
    </main>
  )
}

/** 各节的折叠状态，存在本机。只记用户改过的。 */
const sections = createPreference<Readonly<Record<string, boolean>>>('research-tracker.sections', {
  parse: (raw) => {
    if (!raw) return {}
    try {
      const value: unknown = JSON.parse(raw)
      return value && typeof value === 'object' ? (value as Record<string, boolean>) : {}
    } catch {
      // 内容损坏时按没有折叠过处理，下次折叠会写回正确的内容。
      return {}
    }
  },
  format: (value) => JSON.stringify(value),
})

/** 一节的展开状态与切换函数。 */
export function useSectionOpen(id: string, initial = true): [boolean, (open: boolean) => void] {
  const all = usePreference(sections)
  return [all[id] ?? initial, (open) => sections.set({ ...sections.get(), [id]: open })]
}

interface SectionProps {
  /** 拖放区域、Flip 标记等 data- 属性。 */
  [data: `data-${string}`]: string | undefined
  title: ReactNode
  /** 标题后的数量或状态。 */
  count?: ReactNode
  /** 标题前的圆点等标记。 */
  mark?: ReactNode
  /** 标题行右侧。 */
  actions?: ReactNode
  /** 可折叠：给出标识，状态按它存在本机。 */
  id?: string
  defaultOpen?: boolean
  /** 收起时显示在右侧的摘要。 */
  summary?: ReactNode
  as?: 'h2' | 'h3'
  /** 屏幕外不绘制，值是大致高度（像素）。 */
  lazy?: number
  className?: string
  contentClassName?: string
  children: ReactNode
}

/** 一节：标题行与内容。 */
export function Section({ id, defaultOpen = true, ...props }: SectionProps) {
  return id ? (
    <CollapsibleSection id={id} defaultOpen={defaultOpen} {...props} />
  ) : (
    <SectionFrame {...props} />
  )
}

function CollapsibleSection({
  id,
  defaultOpen,
  ...props
}: Omit<SectionProps, 'id'> & { id: string }) {
  const [open, setOpen] = useSectionOpen(id, defaultOpen)
  return <SectionFrame {...props} open={open} onToggle={() => setOpen(!open)} />
}

function SectionFrame({
  title,
  count,
  mark,
  actions,
  summary,
  as: Heading = 'h2',
  lazy,
  className,
  contentClassName,
  children,
  open = true,
  onToggle,
  ...data
}: Omit<SectionProps, 'id' | 'defaultOpen'> & { open?: boolean; onToggle?: () => void }) {
  const contentId = useId()
  const text = <span className="truncate">{title}</span>
  return (
    <section
      className={cn(!!lazy && open && 'section-lazy', className)}
      style={lazy ? ({ '--lazy-h': `${lazy}px` } as CSSProperties) : undefined}
      {...data}
    >
      <div className="section-header reveal-scope">
        <Heading>
          {onToggle ? (
            <button
              type="button"
              className="section-toggle"
              aria-expanded={open}
              aria-controls={contentId}
              onClick={onToggle}
            >
              <ChevronRight aria-hidden className="chevron" />
              {mark}
              {text}
            </button>
          ) : (
            <span className="flex min-w-0 items-center gap-2">
              {mark}
              {text}
            </span>
          )}
        </Heading>
        {count != null ? (
          <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{count}</span>
        ) : null}
        <div className="actions min-w-0 text-sm text-muted-foreground">
          {open ? null : summary}
          {actions}
        </div>
      </div>
      {onToggle ? (
        <Collapse open={open} id={contentId} className={contentClassName}>
          {children}
        </Collapse>
      ) : (
        <div className={contentClassName}>{children}</div>
      )}
    </section>
  )
}

/** 空状态：一句话加下一步的按钮。 */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p className="text-base">{title}</p>
      {children ? <div className="flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  )
}
