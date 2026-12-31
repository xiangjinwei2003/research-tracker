import { exportJSON, importJSON } from '@/data/normalize'
import { getPersistHealth, readRawPersistItem } from '@/data/persist'
import { isEmptyData, pickData } from '@/data/state'
import { useStore } from '@/data/store'
import { toastUndo } from '@/features/undo/undo'
import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { today } from '@/lib/date'
import { pickFile } from '@/lib/pickFile'
import { freePathInDownloads, getDesktop } from '@/platform/desktop'
import { confirm, toast } from '@/ui'

/** 导出全部数据。数据读不出时导出原始记录，便于恢复。 */
export async function exportData(): Promise<void> {
  const raw = getPersistHealth() === 'unreadable' ? readRawPersistItem() : null
  const body = raw ?? exportJSON(pickData(useStore.getState()))
  const base = `research-tracker${raw === null ? '' : '-unreadable'}-${today()}`
  try {
    const desktop = getDesktop()
    if (desktop) await saveToDownloads(desktop, base, body)
    else {
      download(`${base}.json`, body)
      toast(raw === null ? t('data.exported', { name: `${base}.json` }) : t('data.exportedRaw'))
    }
  } catch (err) {
    toast(t('data.exportFailed', { reason: reasonOf(err) }))
  }
}

/** Artifact 里 `<a download>` 不起作用，桌面版直接写到下载文件夹。 */
async function saveToDownloads(desktop: ClaudeDesktop, base: string, body: string): Promise<void> {
  const { path, name } = await freePathInDownloads(desktop.fs, base, '.json')
  await desktop.fs.writeFile(path, body, 'utf8')
  toast(t('data.exported', { name }), {
    action: { label: t('desktop.showFile'), onSelect: () => void showInFinder(desktop, path) },
  })
}

export async function showInFinder(desktop: ClaudeDesktop, path: string): Promise<void> {
  try {
    await desktop.shell.showItemInFolder(path)
  } catch (err) {
    toast(t('desktop.openFailed', { reason: reasonOf(err) }))
  }
}

function download(name: string, body: string): void {
  const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** 选择一份备份导入，替换当前数据；通知里可以撤销。 */
export async function importData(): Promise<void> {
  const file = await pickFile('application/json')
  if (!file) return
  let state
  try {
    state = importJSON(await file.text())
  } catch (err) {
    toast(t('data.importFailed', { reason: reasonOf(err) }))
    return
  }
  const ok = await confirm({
    title: t('data.importTitle', { count: state.projects.length }),
    description: t('data.importReplace'),
    confirmLabel: t('data.import'),
  })
  if (ok) toastUndo(t('data.imported'), useStore.getState().replaceState(state))
}

/** 清空全部数据；通知里可以撤销。 */
export async function eraseData(): Promise<void> {
  const state = useStore.getState()
  if (getPersistHealth() !== 'unreadable' && isEmptyData(state) && !state.activeTimer) {
    toast(t('data.empty'))
    return
  }
  const ok = await confirm({
    title: t('data.eraseTitle'),
    confirmLabel: t('data.erase'),
    danger: true,
  })
  if (ok) toastUndo(t('data.erased'), useStore.getState().clearAll())
}
