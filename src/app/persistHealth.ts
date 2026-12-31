import { getPersistHealth, subscribePersistHealth, type PersistHealth } from '@/data/persist'
import { useUi } from '@/data/ui'
import { t } from '@/i18n'
import { toast } from '@/ui'

function tell(health: PersistHealth): void {
  switch (health) {
    case 'ok':
      return
    case 'unreadable':
      return toast(t('data.unreadable'), {
        duration: 30_000,
        action: {
          label: t('data.export'),
          onSelect: () => useUi.getState().open({ kind: 'settings' }),
        },
      })
    case 'outdated':
      return toast(t('data.outdated'), {
        duration: 30_000,
        action: { label: t('data.refresh'), onSelect: () => location.reload() },
      })
    case 'write-failed':
      return toast(t('data.writeFailed'))
  }
}

/** 数据读写出问题时提示：读不出、数据比页面新、写入失败。打开时先报告一次当前状态。 */
export function watchPersistHealth(): () => void {
  tell(getPersistHealth())
  return subscribePersistHealth(tell)
}
