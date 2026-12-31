import { useEffect, useState } from 'react'
import { DATA_FILE } from '@/data/fileStore'
import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import {
  disableQuickNoteShortcut,
  enableQuickNoteShortcut,
  QUICK_NOTE_KEYS,
} from '@/platform/quickNote'
import { updateSettings, useSettings } from '@/platform/settings'
import { disableTray, enableTray } from '@/platform/tray'
import { applyWindowOptions, switchWindowMode } from '@/platform/windowMode'
import { Button, SettingRow, Switch } from '@/ui'
import { showInFinder } from './transfer'

type Permission = ClaudeDesktop.Permission
type Permissions = Record<Permission, ClaudeDesktop.PermissionState>

async function grant(desktop: ClaudeDesktop, permission: Permission, what: string): Promise<void> {
  const state = (await desktop.permissions.request([permission]))[permission]
  if (state !== 'granted') throw new Error(t('desktop.needsPermission', { what }))
}

async function setShortcut(desktop: ClaudeDesktop, on: boolean): Promise<void> {
  if (on) {
    await grant(desktop, 'shortcuts', t('desktop.shortcut'))
    if (!(await enableQuickNoteShortcut(desktop)))
      throw new Error(t('desktop.shortcutTaken', { keys: QUICK_NOTE_KEYS }))
  } else await disableQuickNoteShortcut(desktop)
  await updateSettings({ quickNote: on || undefined })
}

async function setMenuBar(desktop: ClaudeDesktop, on: boolean): Promise<void> {
  if (on) {
    await grant(desktop, 'menu-bar', t('desktop.menuBar'))
    await enableTray(desktop)
  } else await disableTray(desktop)
  await updateSettings({ menuBar: on || undefined })
}

/** 窗口会重建并重新加载页面，没有生效时报出原因。 */
async function setTitleBar(desktop: ClaudeDesktop, on: boolean): Promise<void> {
  const next = await updateSettings({ systemTitleBar: on || undefined })
  const result = await applyWindowOptions(desktop, next)
  if (result.error) throw new Error(result.error)
}

/** 桌面版的设置。需要系统权限的功能在点击时请求；被拒绝的改为打开权限设置。 */
export function DesktopSettings({ desktop }: { desktop: ClaudeDesktop }) {
  const [permissions, setPermissions] = useState<Permissions | null>(null)
  const settings = useSettings()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    desktop.permissions.state().then(
      (value) => alive && setPermissions(value),
      (err: unknown) => alive && setError(reasonOf(err)),
    )
    return () => {
      alive = false
    }
  }, [desktop])

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      setPermissions(await desktop.permissions.state())
    } catch (err) {
      setError(reasonOf(err))
    } finally {
      setBusy(false)
    }
  }

  const toggle = (
    label: string,
    on: boolean | undefined,
    set: (desktop: ClaudeDesktop, on: boolean) => Promise<void>,
    permission?: Permission,
  ) => (
    <SettingRow label={label}>
      {permission && permissions?.[permission] === 'denied' ? (
        <Button disabled={busy} onClick={() => void run(() => desktop.permissions.manage())}>
          {t('desktop.manage')}
        </Button>
      ) : (
        <Switch
          label={label}
          checked={!!on && (!permission || permissions?.[permission] === 'granted')}
          disabled={busy || (!!permission && !permissions)}
          onChange={(next) => void run(() => set(desktop, next))}
        />
      )}
    </SettingRow>
  )

  return (
    <>
      {toggle(
        t('desktop.quickNote', { keys: QUICK_NOTE_KEYS }),
        settings.quickNote,
        setShortcut,
        'shortcuts',
      )}
      {toggle(t('desktop.menuBar'), settings.menuBar, setMenuBar, 'menu-bar')}
      {toggle(t('desktop.titleBar'), settings.systemTitleBar, setTitleBar)}
      <SettingRow label={t('desktop.miniWindow')}>
        <Button
          disabled={busy}
          onClick={() =>
            void run(() =>
              permissions?.overlay === 'denied'
                ? desktop.permissions.manage()
                : switchWindowMode(desktop, 'compact'),
            )
          }
        >
          {permissions?.overlay === 'denied' ? t('desktop.manage') : t('desktop.switch')}
        </Button>
      </SettingRow>
      <SettingRow label={t('desktop.dataFile')}>
        <Button onClick={() => void showInFinder(desktop, DATA_FILE)}>
          {t('desktop.showFile')}
        </Button>
      </SettingRow>
      {error ? (
        <p role="alert" className="py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </>
  )
}
