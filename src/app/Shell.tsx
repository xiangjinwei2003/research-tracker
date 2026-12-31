import { lazy, Suspense, useLayoutEffect, useRef } from 'react'
import { Ellipsis, Settings } from 'lucide-react'
import { useUi, type Tab } from '@/data/ui'
import { FocusControl } from '@/features/focus/FocusControl'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { useSizeClass } from '@/lib/viewport'
import { getDesktop } from '@/platform/desktop'
import { currentSettings } from '@/platform/settings'
import { hintAttrs, MenuButton, PageAccessory } from '@/ui'
import { NOTES_PANE } from './loaders'
import { Pages } from './Pages'
import { TAB_ICON, TAB_ORDER, TABBAR_COUNT } from './tabs'

const NotesPane = lazy(NOTES_PANE)

/** 外壳：宽窗口左侧图标栏，窄窗口底部导航，特别宽时右侧可以固定笔记栏。 */
export function Shell() {
  const tab = useUi((s) => s.tab)
  const notesPinned = useUi((s) => s.notesPinned)
  const size = useSizeClass()
  useScrollMemory(tab)
  // 桌面版隐藏了标题栏：红绿灯在侧栏顶部，那一块和页面标题行用来拖动窗口。
  const frameless = getDesktop() !== null && !currentSettings().systemTitleBar
  const compact = size === 'compact'

  return (
    <div className="shell" data-frameless={frameless || undefined}>
      {compact ? null : <Rail frameless={frameless} />}
      <PageAccessory value={compact ? <FocusControl compact /> : null}>
        <Pages tab={tab} />
      </PageAccessory>
      {size === 'expanded' && notesPinned && tab !== 'notes' ? (
        <aside className="shell-aside" aria-label={t('nav.notes')}>
          <Suspense>
            <NotesPane />
          </Suspense>
        </aside>
      ) : null}
      {compact ? <TabBar /> : null}
    </div>
  )
}

function Rail({ frameless }: { frameless: boolean }) {
  const tab = useUi((s) => s.tab)
  return (
    <aside className="rail">
      {frameless ? <div className="app-drag h-8 w-full shrink-0" /> : null}
      <nav className="contents" aria-label={t('nav.label')}>
        {TAB_ORDER.map((id, index) => (
          <TabButton
            key={id}
            id={id}
            current={tab === id}
            className="rail-item"
            {...hintAttrs(t(`nav.${id}`), { shortcut: String(index + 1), hintSide: 'right' })}
          />
        ))}
      </nav>
      <div className="mt-auto flex flex-col items-center gap-1 pt-4">
        <FocusControl />
        <button
          type="button"
          className="rail-item text-muted-foreground"
          aria-label={t('nav.settings')}
          {...hintAttrs(t('nav.settings'), { hintSide: 'right' })}
          onClick={() => useUi.getState().open({ kind: 'settings' })}
        >
          <Settings aria-hidden />
        </button>
      </div>
    </aside>
  )
}

function TabBar() {
  const tab = useUi((s) => s.tab)
  const more = TAB_ORDER.slice(TABBAR_COUNT)
  return (
    <nav className="tabbar glass" aria-label={t('nav.label')}>
      {TAB_ORDER.slice(0, TABBAR_COUNT).map((id) => (
        <TabButton key={id} id={id} current={tab === id} />
      ))}
      <MenuButton
        label={t('ui.more')}
        hint={false}
        side="top"
        className=""
        aria-current={more.includes(tab) ? 'page' : undefined}
        items={() => [
          {
            items: more.map((id) => ({
              label: t(`nav.${id}`),
              icon: TAB_ICON[id].icon,
              onSelect: () => useUi.getState().goTo(id),
            })),
          },
          {
            items: [
              {
                label: t('nav.settings'),
                icon: Settings,
                onSelect: () => useUi.getState().open({ kind: 'settings' }),
              },
            ],
          },
        ]}
      >
        <Ellipsis aria-hidden className="text-muted-foreground" />
      </MenuButton>
    </nav>
  )
}

function TabButton({
  id,
  current,
  className,
  ...hint
}: { id: Tab; current: boolean; className?: string } & Partial<ReturnType<typeof hintAttrs>>) {
  const { icon: Icon, tint } = TAB_ICON[id]
  return (
    <button
      type="button"
      className={className}
      aria-label={t(`nav.${id}`)}
      aria-current={current ? 'page' : undefined}
      onClick={() => {
        // 再点一次当前分区回到顶部。
        if (current) window.scrollTo({ top: 0, behavior: 'smooth' })
        else useUi.getState().goTo(id)
      }}
      {...hint}
    >
      <Icon aria-hidden className={cn(tint)} />
    </button>
  )
}

/** 每个分区各自记住滚动位置，切回来时停在原处。 */
function useScrollMemory(tab: Tab): void {
  const positions = useRef(new Map<Tab, number>())
  useLayoutEffect(() => {
    const saved = positions.current
    window.scrollTo(0, saved.get(tab) ?? 0)
    const remember = () => saved.set(tab, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [tab])
}
