import { PERSIST_NAME, createDebouncedLocalStorage, setPersistBackend } from '@/data/persist'
import { onStorageWrite, useStore } from '@/data/store'

/**
 * 网页版的启动：数据在 localStorage。localStorage 同步读取，rehydrate 在这次调用里完成，
 * 渲染之前 store 已经有数据。别的标签页写入时重新读取，版本旧的写入不采用（见 onStorageWrite）。
 */
export function startWebBoot(): void {
  setPersistBackend(createDebouncedLocalStorage())
  void useStore.persist.rehydrate()
  window.addEventListener('storage', (e) => {
    if (e.key === PERSIST_NAME) onStorageWrite(e.newValue)
  })
}
