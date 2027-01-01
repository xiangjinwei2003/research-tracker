import { FunnelSimple, X } from '@/ui/icons'
import { useStore } from '@/data/store'
import { resetFilter, setFilter, useBoardFilter } from '@/features/tasks/boardFilter'
import { NO_PROJECT, type DueFilter } from '@/features/tasks/taskBoard'
import { t } from '@/i18n'
import { Button, Dot, MenuButton, type MenuGroups } from '@/ui'

const dueLabel = (due: DueFilter): string =>
  ({
    any: t('task.anyDue'),
    overdue: t('task.overdueOnly'),
    today: t('date.today'),
    undated: t('task.undated'),
  })[due]

function items(): MenuGroups {
  const { due, projectId } = useBoardFilter.getState()
  const projects = useStore.getState().projects.filter((p) => !p.archived)
  const project = (id: string, label: string, mark = <Dot hollow />) => ({
    label,
    mark,
    checked: projectId === id,
    onSelect: () => setFilter({ projectId: id }),
  })
  return [
    {
      heading: t('task.due'),
      items: (['any', 'overdue', 'today', 'undated'] as const).map((value) => ({
        label: dueLabel(value),
        checked: due === value,
        onSelect: () => setFilter({ due: value }),
      })),
    },
    {
      heading: t('task.project'),
      items: [
        project('all', t('task.allProjects')),
        project(NO_PROJECT, t('task.noProject')),
        ...projects.map((p) => project(p.id, p.title || t('ui.untitled'), <Dot color={p.color} />)),
      ],
    },
  ]
}

/** 筛选菜单：截止日期与项目。 */
export function FilterMenu() {
  const active = useBoardFilter((f) => f.projectId !== 'all' || f.due !== 'any')
  return (
    <MenuButton label={t('task.filter')} items={items} data-active={active || undefined}>
      <FunnelSimple aria-hidden />
    </MenuButton>
  )
}

/** 生效的筛选条件，点一下移除。 */
export function FilterChips() {
  const { projectId, due } = useBoardFilter()
  const title = useStore((s) => s.projects.find((p) => p.id === projectId)?.title)
  return (
    <div className="flex flex-wrap items-center gap-2 py-2">
      {due !== 'any' ? (
        <Chip label={dueLabel(due)} onRemove={() => setFilter({ due: 'any' })} />
      ) : null}
      {projectId !== 'all' ? (
        <Chip
          label={projectId === NO_PROJECT ? t('task.noProject') : title || t('ui.untitled')}
          onRemove={() => setFilter({ projectId: 'all' })}
        />
      ) : null}
      <Button variant="plain" onClick={() => resetFilter()}>
        {t('task.clearFilter')}
      </Button>
    </div>
  )
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      className="btn max-w-60 bg-accent text-accent-foreground"
      aria-label={`${t('ui.remove')} ${label}`}
      onClick={onRemove}
    >
      <span className="truncate">{label}</span>
      <X aria-hidden className="text-muted-foreground" />
    </button>
  )
}
