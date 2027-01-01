import { useMemo } from 'react'
import { useStore } from '@/data/store'
import { openProject } from '@/data/ui'
import { t } from '@/i18n'
import { Button, Empty, Flip, openContextMenu, Page } from '@/ui'
import { ProgressPie } from './ProgressPie'
import { projectMenu, toggleArchived } from './projectMenu'

/** 归档的项目。 */
export default function ArchivePage() {
  const all = useStore((s) => s.projects)
  const projects = useMemo(() => all.filter((p) => p.archived), [all])
  return (
    <Page title={t('nav.archived')} meta={projects.length || null}>
      {projects.length ? (
        <Flip>
          <ul className="pt-2">
            {projects.map((p) => {
              const done = p.todos.filter((x) => x.done).length
              return (
                <li
                  key={p.id}
                  data-flip={p.id}
                  className="project-row"
                  onContextMenu={(e) => openContextMenu(e, projectMenu(p.id))}
                >
                  <button type="button" className="project-open" onClick={() => openProject(p.id)}>
                    <ProgressPie
                      color={p.color}
                      value={p.todos.length ? done / p.todos.length : 0}
                    />
                    <span className="truncate">{p.title || t('ui.untitled')}</span>
                  </button>
                  <Button variant="plain" onClick={() => toggleArchived(p.id)}>
                    {t('project.unarchive')}
                  </Button>
                </li>
              )
            })}
          </ul>
        </Flip>
      ) : (
        <Empty title={t('project.noArchived')} />
      )}
    </Page>
  )
}
