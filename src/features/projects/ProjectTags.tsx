import type { ProjectTag } from '@/data/types'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'

const TONE: Record<ProjectTag, string> = {
  waiting: 'bg-amber-3 text-amber-11',
  active: 'bg-green-3 text-green-11',
  urgent: 'bg-red-3 text-red-11',
  casual: 'bg-selected text-muted-foreground',
}

const CHIP = 'shrink-0 rounded-sm px-2 text-sm leading-6'

/** 项目的标签。 */
export function ProjectTags({ tags }: { tags?: ProjectTag[] }) {
  return tags?.map((tag) => (
    <span key={tag} className={cn(CHIP, TONE[tag])}>
      {t(`project.tag.${tag}`)}
    </span>
  ))
}

/** 可以点选的标签。 */
export function TagToggle({
  tag,
  on,
  onToggle,
}: {
  tag: ProjectTag
  on: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={cn(
        CHIP,
        'pointer-coarse:py-2 focus-ring',
        on ? TONE[tag] : 'hairline text-muted-foreground',
      )}
    >
      {t(`project.tag.${tag}`)}
    </button>
  )
}
