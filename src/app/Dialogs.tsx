import { lazy, Suspense, type ReactNode } from 'react'
import { useUi, type Dialog } from '@/data/ui'
import { DIALOG } from './loaders'

const ProjectDialog = lazy(DIALOG.project)
const EditTaskDialog = lazy(DIALOG.todo)
const NewTaskDialog = lazy(DIALOG.newTodo)
const TodoPromptDialog = lazy(DIALOG.prompt)
const ComposeDialog = lazy(DIALOG.compose)
const LinkDialog = lazy(DIALOG.link)
const VoiceCaptureDialog = lazy(DIALOG.capture)
const ManualSessionDialog = lazy(DIALOG.log)
const CalendarSubscribeDialog = lazy(DIALOG.subscribe)
const SettingsDialog = lazy(DIALOG.settings)
const GoalDialog = lazy(DIALOG.goal)

/** 当前的对话框。同一时间只有一个，状态在 data/ui.ts。 */
export function Dialogs() {
  const dialog = useUi((s) => s.dialog)
  if (!dialog) return null
  const onClose = () => useUi.getState().close(dialog)
  return <Suspense key={keyOf(dialog)}>{content(dialog, onClose)}</Suspense>
}

/** 从一个任务换到另一个任务时重新挂载，表单状态不串。 */
function keyOf(dialog: Dialog): string {
  if ('id' in dialog) return `${dialog.kind} ${dialog.id}`
  if ('todoId' in dialog) return `${dialog.kind} ${dialog.todoId}`
  return 'noteId' in dialog ? `${dialog.kind} ${dialog.noteId}` : dialog.kind
}

function content(dialog: Dialog, onClose: () => void): ReactNode {
  switch (dialog.kind) {
    case 'project':
      return <ProjectDialog projectId={dialog.id} onClose={onClose} />
    case 'todo':
      return <EditTaskDialog todoId={dialog.id} onClose={onClose} />
    case 'new-todo':
      return <NewTaskDialog target={dialog} onClose={onClose} />
    case 'prompt':
      return <TodoPromptDialog todoId={dialog.todoId} onClose={onClose} />
    case 'compose':
      return <ComposeDialog noteId={dialog.noteId} onClose={onClose} />
    case 'link':
      return <LinkDialog noteId={dialog.noteId} onClose={onClose} />
    case 'capture':
      return <VoiceCaptureDialog onClose={onClose} />
    case 'log':
      return <ManualSessionDialog date={dialog.date} onClose={onClose} />
    case 'subscribe':
      return <CalendarSubscribeDialog onClose={onClose} />
    case 'settings':
      return <SettingsDialog onClose={onClose} />
    case 'goal':
      return <GoalDialog onClose={onClose} />
  }
}
