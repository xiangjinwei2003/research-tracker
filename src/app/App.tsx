import { lazy, Suspense, useEffect } from 'react'
import { startCalendarSync } from '@/features/calendar/calendarSync'
import { migrateLegacyMemo } from '@/features/notes/legacyMemo'
import { useLocale } from '@/i18n'
import { getDesktop } from '@/platform/desktop'
import { watchFocus } from '@/platform/focusSession'
import { currentSettings } from '@/platform/settings'
import { UiHosts } from '@/ui'
import { CrashGuard } from './CrashGuard'
import { startDesktop } from './desktop'
import { Dialogs } from './Dialogs'
import { watchPersistHealth } from './persistHealth'
import { prefetchWhenIdle } from './loaders'
import { Shell } from './Shell'
import { startShortcuts } from './shortcuts'

const CompactNotes = lazy(() => import('@/features/notes/CompactNotes'))

/** 与界面无关的常驻服务。需要停止的返回停止函数。 */
const SERVICES: (() => (() => void) | void)[] = [
  watchPersistHealth,
  watchFocus,
  startShortcuts,
  startDesktop,
  startCalendarSync,
  migrateLegacyMemo,
  prefetchWhenIdle,
]

export default function App() {
  useEffect(() => {
    const stops = SERVICES.map((start) => start())
    return () => stops.forEach((stop) => stop?.())
  }, [])
  // 切换语言时整个界面重新挂载，所有文字按新语言取。
  const locale = useLocale()
  // 置顶小窗只显示今天的笔记，计时、快捷键照常生效。
  const mini = getDesktop() !== null && currentSettings().windowMode === 'compact'
  return (
    <CrashGuard key={locale}>
      <Suspense>{mini ? <CompactNotes /> : <Shell />}</Suspense>
      <Dialogs />
      <UiHosts />
    </CrashGuard>
  )
}
