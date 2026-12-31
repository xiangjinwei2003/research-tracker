import { useEffect } from 'react'
import { useUi, type Tab } from '@/data/ui'
import { Toaster } from '@/shared/ui/sonner'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { getDesktop } from '@/platform/desktop'
import { currentSettings } from '@/platform/settings'
import { Board } from '@/features/tasks/Board'
import { Dashboard } from '@/features/projects/Dashboard'
import { ProjectDialog } from '@/features/projects/ProjectDialog'
import { EditTaskDialog } from '@/features/tasks/EditTaskDialog'
import { Notes } from '@/features/notes/Notes'
import { NotesPane } from '@/features/notes/NotesPane'
import { CompactNotes } from '@/features/notes/CompactNotes'
import { useLegacyMemoMigration } from '@/features/notes/useLegacyMemoMigration'
import { Timeline } from '@/features/calendar/Timeline'
import { startCalendarSync } from '@/features/calendar/calendarSync'
import { Review } from '@/features/focus/Review'
import { useFocusCompletion } from '@/features/focus/useFocusCompletion'
import { PhdReview } from '@/features/phd/PhdReview'
import { Header } from './Header'
import { useDesktopIntegration } from './useDesktopIntegration'
import { useGlobalShortcuts } from './useGlobalShortcuts'
import { usePersistHealthNotice } from './usePersistHealthNotice'

/** 外壳：全局副作用、当前分区、右侧笔记栏、项目详情与任务详情。界面状态在 data/ui.ts。 */
export default function App() {
  useFocusCompletion()
  useGlobalShortcuts()
  useDesktopIntegration()
  useLegacyMemoMigration()
  usePersistHealthNotice()
  // 苹果日历同步：网页版走同源接口，桌面版用 curl 发到生产域名。
  useEffect(() => startCalendarSync(), [])

  const tab = useUi((s) => s.tab)
  const notesPinned = useUi((s) => s.notesPinned)
  const editingProjectId = useUi((s) => s.editingProjectId)
  const closeProject = useUi((s) => s.closeProject)
  const editingTodoId = useUi((s) => s.editingTodoId)
  const closeTodo = useUi((s) => s.closeTodo)

  // 置顶小窗只显示今天的笔记；计时结束、快捷键等全局处理照常生效。
  if (getDesktop() && currentSettings().windowMode === 'compact') {
    return (
      <TooltipProvider delayDuration={200}>
        <Toaster position="bottom-right" />
        <CompactNotes />
      </TooltipProvider>
    )
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className="min-h-full bg-background text-foreground">
        {/* 首页底部有两个大按钮，提示让到它们上方。 */}
        <Toaster
          position="bottom-right"
          {...(tab === 'dashboard'
            ? { offset: { bottom: 104 }, mobileOffset: { bottom: 104 } }
            : {})}
        />
        <Header aside={notesPinned && tab !== 'notes' ? <NotesPane /> : null}>
          <Page tab={tab} />
        </Header>
        {editingProjectId ? (
          <ProjectDialog
            key={editingProjectId}
            projectId={editingProjectId}
            onClose={closeProject}
          />
        ) : null}
        {editingTodoId ? (
          <EditTaskDialog key={editingTodoId} todoId={editingTodoId} onClose={closeTodo} />
        ) : null}
      </div>
    </TooltipProvider>
  )
}

function Page({ tab }: { tab: Tab }) {
  switch (tab) {
    case 'dashboard':
      return <Board />
    case 'notes':
      return <Notes />
    case 'timeline':
      return <Timeline />
    case 'review':
      return <Review />
    case 'phd':
      return <PhdReview />
    case 'archived':
      return <Dashboard showArchived />
  }
}
