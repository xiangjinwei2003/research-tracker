import { useState } from 'react'
import { Copy } from 'lucide-react'
import { t } from '@/i18n'
import { clock, monthDay } from '@/i18n/format'
import { isoDay, today } from '@/lib/date'
import { reasonOf } from '@/lib/error'
import { openSchemeUrl } from '@/platform/claudeCode'
import { Button, confirm, IconButton, Input, Modal, Switch, toast } from '@/ui'
import {
  disableSync,
  enableSync,
  regenerate,
  syncNow,
  useCalendarSync,
  webcalUrl,
} from './calendarSync'

/** 订阅到系统日历：开关、状态与订阅地址。 */
export default function CalendarSubscribeDialog({ onClose }: { onClose: () => void }) {
  const { settings, phase, error } = useCalendarSync()
  const [busy, setBusy] = useState(false)
  const enabled = settings?.enabled === true
  const url = enabled && settings.icsUrl ? webcalUrl(settings.icsUrl) : ''
  const failed = phase === 'error' || phase === 'unconfigured'

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast(t('prompt.copied'))
    } catch (err) {
      toast(t('calendar.copyFailed', { reason: reasonOf(err) }))
    }
  }
  const renew = async () => {
    const ok = await confirm({
      title: t('calendar.renewTitle'),
      description: t('calendar.renewBody'),
      confirmLabel: t('calendar.renew'),
      danger: true,
    })
    if (ok) await run(regenerate)
  }

  return (
    <Modal
      title={t('calendar.subscribe')}
      onClose={onClose}
      footer={
        url ? (
          <>
            <Button variant="plain" disabled={busy} onClick={() => void renew()}>
              {t('calendar.renew')}
            </Button>
            <Button
              variant="primary"
              className="ml-auto"
              onClick={() =>
                // 桌面版的页面里 webcal:// 链接不可靠，openSchemeUrl 用系统的 open 命令打开。
                openSchemeUrl(url).catch((err: unknown) =>
                  toast(t('calendar.openFailed', { reason: reasonOf(err) })),
                )
              }
            >
              {t('calendar.open')}
            </Button>
          </>
        ) : null
      }
    >
      <div className="grid gap-4">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p>{t('calendar.sync')}</p>
            <p role="status" className="text-sm text-muted-foreground">
              {!enabled
                ? t('calendar.privacy')
                : failed
                  ? null
                  : phase === 'syncing'
                    ? t('calendar.syncing')
                    : settings.lastSyncAt
                      ? t('calendar.syncedAt', { time: when(settings.lastSyncAt) })
                      : t('calendar.waiting')}
            </p>
            {failed ? (
              <p role="alert" className="text-sm wrap-anywhere text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          {enabled && failed ? (
            <Button disabled={busy} onClick={() => void run(() => syncNow(true))}>
              {t('calendar.retry')}
            </Button>
          ) : null}
          <Switch
            label={t('calendar.sync')}
            checked={enabled}
            disabled={busy}
            onChange={(on) => void run(on ? enableSync : disableSync)}
          />
        </div>
        {url ? (
          <div className="flex gap-1">
            <Input
              readOnly
              aria-label={t('calendar.url')}
              value={url}
              onFocus={(e) => e.currentTarget.select()}
            />
            <IconButton label={t('prompt.copy')} onClick={() => void copy()}>
              <Copy aria-hidden />
            </IconButton>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}

/** 今天只写时刻，其他日子加上日期。 */
function when(ms: number): string {
  const day = isoDay(new Date(ms))
  return day === today() ? clock(ms) : `${monthDay(day)} ${clock(ms)}`
}
