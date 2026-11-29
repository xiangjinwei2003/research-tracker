import { useId, useState, type ReactNode } from 'react'
import { SectionHeader } from './SectionHeader'

interface Props {
  title: string
  /** 收起时显示在右侧的摘要（截止日期、条数等），展开后由内容代替。 */
  summary?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}

/** 可折叠的一节：标题行与其他节标题一致，收起时右侧显示摘要。 */
export function CollapsibleSection({ title, summary, defaultOpen = false, children }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <section>
      <SectionHeader
        as="h3"
        title={title}
        collapse={{ open, onToggle: () => setOpen((v) => !v), controls: id }}
        actions={
          !open && summary ? (
            <span className="min-w-0 truncate text-sm text-muted-foreground">{summary}</span>
          ) : null
        }
      />
      {open ? (
        <div id={id} className="px-2 pb-2 pt-3">
          {children}
        </div>
      ) : null}
    </section>
  )
}
