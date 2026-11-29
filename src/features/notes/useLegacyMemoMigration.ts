import { useEffect } from 'react'
import { useStore } from '@/data/store'
import { legacyMemoText } from '@/data/notes'
import { today } from '@/shared/lib/date'
import { toast } from '@/shared/lib/toast'
import { IN_ARTIFACT } from '@/platform/runtime'

/** Schema 8 之前网页版侧栏便签的存储键，以及迁移完成的标记。 */
const MEMO_KEY = 'research-tracker.memo'
const MEMO_MIGRATED_KEY = 'research-tracker.memo-migrated'

/**
 * 网页版的侧栏便签（Schema 8 之前）迁移为今天的一条笔记。先写标记再建笔记，
 * 标记写不进去时不建，避免每次打开都重复一条。原便签内容保留在原来的键里。
 */
export function useLegacyMemoMigration(): void {
  useEffect(() => {
    if (IN_ARTIFACT) return
    let memo: string | null
    let migrated: boolean
    try {
      memo = localStorage.getItem(MEMO_KEY)
      migrated = localStorage.getItem(MEMO_MIGRATED_KEY) === '1'
      if (!migrated) localStorage.setItem(MEMO_MIGRATED_KEY, '1')
    } catch {
      // 读写不了 localStorage 时不迁移，下次能读写时再做。
      return
    }
    const text = legacyMemoText(memo, migrated)
    if (!text) return
    useStore.getState().addNote({ date: today(), text })
    toast({ message: '侧栏便签已移到今天的笔记' })
  }, [])
}
