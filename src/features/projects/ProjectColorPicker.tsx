import { PROJECT_COLOR_PRESETS } from '@/data/types'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { Dot, Popover } from '@/ui'

/** 项目颜色：按钮显示当前颜色，点开选预设。 */
export function ProjectColorPicker({
  value,
  onChange,
}: {
  value: string
  onChange: (color: string) => void
}) {
  return (
    <Popover
      align="start"
      label={t('project.color')}
      trigger={
        <button
          type="button"
          className="field flex w-(--control) shrink-0 items-center justify-center p-0"
          aria-label={t('project.color')}
          data-hint={t('project.color')}
        >
          <Dot color={value} className="size-4" />
        </button>
      }
    >
      {(close) => (
        <div className="grid grid-cols-6 gap-1">
          {PROJECT_COLOR_PRESETS.map((color, i) => (
            <button
              key={color}
              type="button"
              aria-label={`${t('project.color')} ${i + 1}`}
              aria-pressed={value === color}
              className={cn('btn btn-icon', value === color && 'bg-selected')}
              onClick={() => {
                onChange(color)
                close()
              }}
            >
              <Dot color={color} className="size-5" />
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}
