import { useRef, useState, type ReactNode } from 'react'
import { AppWindow, Download, Trash2, Upload } from 'lucide-react'
import { useStore } from '@/data/store'
import { exportJSON, importJSON } from '@/data/normalize'
import { getPersistHealth, readRawPersistItem } from '@/data/persist'
import type { AppState } from '@/data/types'
import { toast } from '@/shared/lib/toast'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { freePathInDownloads, getDesktop } from '@/platform/desktop'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/shared/ui/dropdown-menu'
import { DesktopSettingsDialog } from './DesktopSettingsDialog'

const reasonOf = (err: unknown) => (err instanceof Error ? err.message : String(err))

/** 导出全部数据。数据读不出时导出原始记录，便于恢复。 */
function exportData(): void {
  const unreadable = getPersistHealth() === 'unreadable'
  const raw = unreadable ? readRawPersistItem() : null
  const dumpRaw = unreadable && raw != null
  const { projects, inbox, sessions, notes, reviews, version } = useStore.getState()
  const body = dumpRaw ? raw : exportJSON({ projects, inbox, sessions, notes, reviews, version })
  const base = `${dumpRaw ? 'research-tracker-unreadable' : 'research-tracker'}-${new Date().toISOString().slice(0, 10)}`
  const desktop = getDesktop()
  if (desktop) {
    // Artifact 里 <a download> 不起作用，桌面版直接写到下载文件夹。
    void freePathInDownloads(desktop.fs, base, '.json')
      .then(async ({ path, name }) => {
        await desktop.fs.writeFile(path, body, 'utf8')
        toast({
          message: `已导出到下载文件夹：${name}`,
          action: {
            label: '在访达中显示',
            onClick: () =>
              void desktop.shell
                .showItemInFolder(path)
                .catch((err: unknown) => toast({ message: `打开访达失败：${reasonOf(err)}` })),
          },
        })
      })
      .catch((err: unknown) => toast({ message: `导出失败：${reasonOf(err)}` }))
    return
  }
  const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${base}.json`
  a.click()
  URL.revokeObjectURL(url)
  toast({ message: dumpRaw ? '已导出无法解析的原始记录' : '已导出 JSON 备份' })
}

/**
 * 数据管理菜单：导出、导入、桌面应用设置、清空。触发按钮由外壳给出（侧栏与窄屏顶栏的样式不同），
 * 必须是一个 DropdownMenuTrigger。导入与清空先确认，执行后的通知里可以撤销。
 */
export function DataMenu({ trigger }: { trigger: ReactNode }) {
  const replaceState = useStore((s) => s.replaceState)
  const clearAll = useStore((s) => s.clearAll)
  const undo = useStore((s) => s.undo)
  const fileRef = useRef<HTMLInputElement>(null)
  const [pendingImport, setPendingImport] = useState<AppState | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const desktop = getDesktop()

  const readImport = async (file: File) => {
    try {
      setPendingImport(importJSON(await file.text()))
    } catch (err) {
      toast({ message: `导入失败：${reasonOf(err)}` })
    }
  }
  const applyImport = (state: AppState) => {
    const token = replaceState(state)
    toast({
      message: `已导入 ${state.projects.length} 个项目`,
      action: { label: '撤销', onClick: () => undo(token) },
    })
  }
  const askClear = () => {
    const state = useStore.getState()
    const empty =
      !state.projects.length &&
      !state.inbox.length &&
      !state.sessions.length &&
      !state.notes.length &&
      !state.activeTimer
    if (getPersistHealth() !== 'unreadable' && empty) {
      toast({ message: '当前没有任何数据' })
      return
    }
    setConfirmClear(true)
  }
  const applyClear = () => {
    const token = clearAll()
    toast({ message: '已清空全部数据', action: { label: '撤销', onClick: () => undo(token) } })
  }

  return (
    <>
      <DropdownMenu>
        {trigger}
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={exportData}>
            <Download />
            导出 JSON 备份
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
            <Upload />
            从文件导入
          </DropdownMenuItem>
          {desktop ? (
            <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
              <AppWindow />
              桌面应用设置
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={askClear}>
            <Trash2 />
            清空全部数据
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void readImport(file)
          e.target.value = ''
        }}
      />
      <ConfirmDialog
        open={pendingImport !== null}
        onOpenChange={(open) => {
          if (!open) setPendingImport(null)
        }}
        title={`导入 ${pendingImport?.projects.length ?? 0} 个项目`}
        description="导入的数据将替换当前全部数据，可在通知里撤销。"
        confirmLabel="导入"
        onConfirm={() => {
          if (pendingImport) applyImport(pendingImport)
        }}
      />
      {desktop ? (
        <DesktopSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      ) : null}
      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="清空全部数据"
        description="项目、任务、笔记、专注记录与正在进行的计时都会清空，可在通知里撤销。"
        confirmLabel="清空"
        destructive
        onConfirm={applyClear}
      />
    </>
  )
}
