import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/shared/lib/cn'

interface Props {
  title: ReactNode
  /** 标题旁的数量或简短状态，13px 次要色。 */
  count?: ReactNode
  /** 标题前 16px 宽的位置，放圆点等标记。可折叠时这里是折叠箭头。 */
  leading?: ReactNode
  /** 可折叠：点击标题切换。controls 为内容区的 id。 */
  collapse?: { open: boolean; onToggle: () => void; controls?: string }
  /** 右侧的操作或摘要。只在悬停时出现的按钮加 reveal 类，这一行是它的作用域。 */
  actions?: ReactNode
  /** 标题元素的层级，页面里是 h2，对话框里是 h3。 */
  as?: 'h2' | 'h3'
  className?: string
}

/**
 * 节标题：高 36px，左右 8px，下边 0.5px 线；标题 15px 半粗，数量 13px 次要色。
 * 首页分组、项目列表、项目详情、博士申请都用这一种。
 */
export function SectionHeader({
  title,
  count,
  leading,
  collapse,
  actions,
  as: Heading = 'h2',
  className,
}: Props) {
  const mark = collapse ? (
    <ChevronRight
      aria-hidden
      className={cn(
        'size-4 text-muted-foreground transition-transform',
        collapse.open && 'rotate-90',
      )}
    />
  ) : (
    leading
  )
  const head = (
    <>
      {mark ? (
        <span className="flex size-4 shrink-0 items-center justify-center">{mark}</span>
      ) : null}
      <span className="truncate">{title}</span>
    </>
  )
  return (
    <div
      className={cn(
        'reveal-scope flex h-9 items-center gap-2 border-b-[0.5px] border-border px-2',
        className,
      )}
    >
      <Heading className="flex min-w-0 items-center text-base font-semibold">
        {collapse ? (
          <button
            type="button"
            onClick={collapse.onToggle}
            aria-expanded={collapse.open}
            aria-controls={collapse.controls}
            className="focus-ring -mx-1 flex min-w-0 items-center gap-2 rounded-md px-1"
          >
            {head}
          </button>
        ) : (
          <span className="flex min-w-0 items-center gap-2">{head}</span>
        )}
      </Heading>
      {count != null ? (
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{count}</span>
      ) : null}
      {actions ? <div className="ml-auto flex min-w-0 items-center gap-1">{actions}</div> : null}
    </div>
  )
}
