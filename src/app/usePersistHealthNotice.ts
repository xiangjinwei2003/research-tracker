import { useEffect } from 'react'
import { getPersistHealth, subscribePersistHealth, type PersistHealth } from '@/data/persist'
import { toast } from '@/shared/lib/toast'
import { IN_ARTIFACT } from '@/platform/runtime'

function tell(health: PersistHealth): void {
  if (health === 'unreadable') {
    toast({ message: '本地数据无法读取，原记录未覆盖。请导出原始记录，或清空后继续。' })
  } else if (health === 'outdated') {
    toast({
      message: '数据由更新版本的页面写入，这个页面的版本较旧，改动不会保存。请刷新页面。',
      durationMs: 30_000,
    })
  } else if (health === 'write-failed') {
    toast({ message: IN_ARTIFACT ? '本次改动未能写入数据文件' : '本次改动未能写入浏览器存储' })
  }
}

/** 数据读写出问题时提示：读不出、数据比页面新、写入失败。打开时先报告一次当前状态。 */
export function usePersistHealthNotice(): void {
  useEffect(() => {
    tell(getPersistHealth())
    return subscribePersistHealth(tell)
  }, [])
}
