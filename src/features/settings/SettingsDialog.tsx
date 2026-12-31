import { LOCALES, locale, setLocale, t, type Locale } from '@/i18n'
import { usePreference } from '@/lib/preference'
import { getDesktop } from '@/platform/desktop'
import { reminder } from '@/platform/reminder'
import { Button, Modal, Segmented, SettingRow, Switch } from '@/ui'
import { DesktopSettings } from './DesktopSettings'
import { eraseData, exportData, importData } from './transfer'

/** 设置：语言、提醒、桌面版的功能、数据。 */
export default function SettingsDialog({ onClose }: { onClose: () => void }) {
  const remind = usePreference(reminder)
  const desktop = getDesktop()
  return (
    <Modal size="sm" title={t('nav.settings')} onClose={onClose}>
      <div className="divided">
        <SettingRow label={t('settings.language')}>
          <Segmented
            label={t('settings.language')}
            value={locale()}
            options={Object.entries(LOCALES).map(([value, label]) => ({
              value: value as Locale,
              label,
            }))}
            onChange={setLocale}
          />
        </SettingRow>
        <SettingRow label={t('settings.reminder')}>
          <Switch label={t('settings.reminder')} checked={remind} onChange={reminder.set} />
        </SettingRow>
        {desktop ? <DesktopSettings desktop={desktop} /> : null}
        <SettingRow label={t('data.title')}>
          <div className="flex flex-wrap justify-end gap-1">
            <Button onClick={() => void exportData()}>{t('data.export')}</Button>
            <Button onClick={() => void importData()}>{t('data.import')}</Button>
            <Button variant="danger" onClick={() => void eraseData()}>
              {t('data.erase')}
            </Button>
          </div>
        </SettingRow>
      </div>
    </Modal>
  )
}
