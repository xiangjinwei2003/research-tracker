import { useStore } from '@/data/store'
import { t } from '@/i18n'
import { toast } from '@/ui'

/** 删除一类的操作完成后的通知，带撤销按钮。token 为空表示没有改动，不通知。 */
export function toastUndo(message: string, token: string): void {
  if (!token) return
  toast(message, {
    action: { label: t('ui.undo'), onSelect: () => void useStore.getState().undo(token) },
  })
}

/** 撤销最近一次删除类操作。没有可撤销的返回 false。 */
export function undoLast(): boolean {
  const entry = useStore.getState().undo()
  if (!entry) return false
  toast(t('undo.done', { what: t(`undo.${entry.kind}`) }))
  return true
}
