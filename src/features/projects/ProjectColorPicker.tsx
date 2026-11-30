import { useState } from 'react'
import { PROJECT_COLOR_PRESETS } from '@/data/types'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Hint } from '@/shared/components/Hint'
import { cn } from '@/shared/lib/cn'

/**
 * 项目身份色的色块与预设色板。选中的颜色显示为任务行和项目列表里的圆点。
 */
export function ProjectColorPicker({
  value,
  onChange,
}: {
  value: string
  onChange: (color: string) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label="项目颜色">
        <PopoverTrigger asChild>
          <button
            type="button"
            className="hairline focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md"
            style={{ background: value || 'transparent' }}
            aria-label="项目颜色"
          />
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="start" className="w-auto p-2">
        <div className="grid grid-cols-6 gap-1.5">
          {PROJECT_COLOR_PRESETS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                onChange(c)
                setOpen(false)
              }}
              className={cn(
                'focus-ring size-5 rounded-full',
                // 选中的颜色用 2px 前景色描边标出，其余只有 0.5px 描边。
                value === c ? 'ring-2 ring-inset ring-foreground' : 'hairline',
              )}
              style={{ background: c }}
              aria-label={`选择颜色 ${c}`}
            />
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
