import { useEffect, useId, useState } from 'react'
import { t } from '@/i18n'
import { getDesktop } from '@/platform/desktop'
import { isAbsoluteFolder } from '@/platform/claudeLink'
import { listProjectFolders } from '@/platform/folders'
import { Input } from '@/ui'

/**
 * 项目目录的绝对路径。桌面版从 ~/Documents/Projects 列出子目录作为候选，也可以直接输入。
 * 候选列表读不到时只少了候选，输入照常可用。
 */
export function FolderField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const [options, setOptions] = useState<string[]>([])
  const listId = useId()

  useEffect(() => {
    if (!getDesktop()) return
    let alive = true
    listProjectFolders().then(
      (list) => {
        if (alive) setOptions(list)
      },
      (err) =>
        console.warn('[research-tracker] 读取 ~/Documents/Projects 失败，目录候选为空。', err),
    )
    return () => {
      alive = false
    }
  }, [])

  return (
    <>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list={options.length ? listId : undefined}
        placeholder={t('project.folder')}
        aria-label={t('project.folder')}
        spellCheck={false}
        aria-invalid={(!!value && !value.startsWith('~') && !isAbsoluteFolder(value)) || undefined}
      />
      {options.length ? (
        <datalist id={listId}>
          {options.map((path) => (
            <option key={path} value={path} />
          ))}
        </datalist>
      ) : null}
    </>
  )
}
