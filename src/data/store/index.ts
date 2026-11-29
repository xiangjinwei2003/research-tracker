import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Project, Todo } from '@/data/types'
import { today } from '@/shared/lib/date'
import {
  SCHEMA_VERSION,
  normalizeState,
  normalizeActiveTimer,
  normalizeProject,
  respreadAutoColors,
  exportJSON,
  importJSON,
} from '@/data/normalize'
import { PERSIST_NAME, markPersistHealth, persistStorage, type Persisted } from '@/data/persist'
import { createAnalysesSlice } from './analysesSlice'
import { createHistorySlice } from './historySlice'
import { createNotesSlice } from './notesSlice'
import { createProjectsSlice } from './projectsSlice'
import { createSessionsSlice } from './sessionsSlice'
import type { Store } from './types'

export { PERSIST_NAME, SCHEMA_VERSION, exportJSON, importJSON, normalizeProject, normalizeState }
export type { Store, UndoEntry } from './types'

/**
 * 领域数据的唯一来源。按领域分片（projectsSlice、sessionsSlice、notesSlice、analysesSlice、historySlice），
 * 合成一个 store。存储后端由启动流程注入（见 ../persist.ts 的 setPersistBackend）。
 */
export const useStore = create<Store>()(
  persist(
    (...a) => ({
      ...createProjectsSlice(...a),
      ...createSessionsSlice(...a),
      ...createNotesSlice(...a),
      ...createAnalysesSlice(...a),
      ...createHistorySlice(...a),
    }),
    {
      name: PERSIST_NAME,
      // 存储后端由启动流程设置后再 rehydrate：网页版见 app/webBoot.ts，桌面版见 app/boot.ts。
      storage: persistStorage,
      skipHydration: true,
      partialize: persistedPart,
      version: SCHEMA_VERSION,
      migrate: (persisted: unknown, fromVersion: number) =>
        hydratePersisted(persisted, fromVersion),
      merge: (persisted, current) => ({
        ...current,
        ...hydratePersisted(persisted, SCHEMA_VERSION),
        undoStack: [],
      }),
    },
  ),
)

/**
 * 网页版：别的标签页写入了数据（app/webBoot.ts 监听 storage 事件后调用）。版本比当前代码旧时不采用（会去掉新字段），把当前状态写回，
 * 那个旧标签页读到更新的版本后会停止写入；版本相同或更新时重新读取。
 */
export function onStorageWrite(newValue: string | null): void {
  let version: unknown
  try {
    version = newValue ? (JSON.parse(newValue) as { version?: unknown }).version : undefined
  } catch {
    version = undefined
  }
  if (typeof version === 'number' && version < SCHEMA_VERSION) {
    console.warn(
      `[research-tracker] 另一个标签页用旧版本（${version}）写入了数据，已保留当前数据并写回。`,
    )
    useStore.setState({})
    return
  }
  void useStore.persist.rehydrate()
}

/** 写入存储的部分。函数声明会提升，create() 调用时已可用。 */
function persistedPart(s: Store): Persisted {
  return {
    projects: s.projects,
    sessions: s.sessions,
    notes: s.notes,
    analyses: s.analyses,
    activeTimer: s.activeTimer,
    version: s.version,
  }
}

/** 当前状态按存储格式打包，桌面版在迁移后补写一次文件时使用。 */
export function persistedSnapshot(): { state: Persisted; version: number } {
  return { state: persistedPart(useStore.getState()), version: SCHEMA_VERSION }
}

function hydratePersisted(persisted: unknown, fromVersion: number) {
  // 数据由更新版本的代码写入：按旧规则读会去掉新字段，写回就丢数据。停止写入并让水合失败。
  if (fromVersion > SCHEMA_VERSION) {
    markPersistHealth('outdated')
    throw new Error(
      `[research-tracker] 数据版本 ${fromVersion} 比当前代码的 ${SCHEMA_VERSION} 新，请刷新页面`,
    )
  }
  const state = normalizeState(persisted)
  const raw =
    persisted && typeof persisted === 'object' ? (persisted as Record<string, unknown>) : null
  return {
    projects: fromVersion < 6 ? respreadAutoColors(state.projects) : state.projects,
    sessions: state.sessions,
    notes: state.notes,
    analyses: state.analyses,
    activeTimer: normalizeActiveTimer(raw?.activeTimer),
    version: SCHEMA_VERSION,
  }
}

/** Pure helpers used outside the store */

/** Up to N incomplete todos, overdue first then by endDate (undated sink last). */
export function upcomingTodos(p: Project, n = 3): Todo[] {
  const t = today()
  const incomplete = p.todos.filter((x) => !x.done)
  return [...incomplete]
    .sort((a, b) => {
      const aOver = !!a.endDate && a.endDate < t
      const bOver = !!b.endDate && b.endDate < t
      if (aOver !== bOver) return aOver ? -1 : 1
      const da = a.endDate || '9999-12-31'
      const db = b.endDate || '9999-12-31'
      return da.localeCompare(db)
    })
    .slice(0, n)
}
