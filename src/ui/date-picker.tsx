import type { ComponentProps } from 'react'
import {
  Calendar,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from '@ui-sdk/react/calendar'
import { Popover, PopoverContent, createPopoverController } from '@ui-sdk/react/popover'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { create } from 'zustand'
import { today } from '@/lib/date'
import { cn } from '@/lib/cn'
import { languageTag, t } from '@/i18n'
import { dayTitle } from '@/i18n/format'
import { Button } from './button'

interface DateRequest {
  value: string
  max?: string
  clearable: boolean
}

interface Placement {
  align: 'start' | 'end'
  /** 从对话框里打开时放进对话框，对话框以外的内容不能操作。 */
  container: Element | null
}

const controller = createPopoverController<DateRequest>()
const usePlacement = create<Placement>()(() => ({ align: 'start', container: null }))
let answer: string | null = null

interface PickDateOptions {
  /** 弹层对齐的元素，关闭后焦点回到它或 returnFocus。 */
  anchor: HTMLElement
  value?: string
  /** 可选的最晚日期（含）。 */
  max?: string
  /** 显示「清除」，选中后返回空字符串。 */
  clearable?: boolean
  align?: 'start' | 'end'
  returnFocus?: HTMLElement | null
}

/**
 * 弹出月历选一个日期。返回 YYYY-MM-DD，选「清除」返回空字符串，没有选就关闭返回 null。
 * 全应用共用一个月历，任何按钮、菜单项、快捷键都可以调用。
 */
export async function pickDate({
  anchor,
  value = '',
  max,
  clearable = false,
  align = 'start',
  returnFocus = anchor,
}: PickDateOptions): Promise<string | null> {
  answer = null
  anchor.setAttribute('data-open', '')
  usePlacement.setState({ align, container: anchor.closest('.dialog') })
  const { reason } = await controller.open({ payload: { value, max, clearable }, anchor })
  anchor.removeAttribute('data-open')
  // 点了弹层外面时，焦点留在用户点的地方。
  if (reason !== 'outside-press' && reason !== 'focus-out') returnFocus?.focus()
  return answer
}

export function DatePickerHost() {
  const { align, container } = usePlacement()
  const choose = (iso: string) => {
    answer = iso
    controller.close()
  }
  return (
    <Popover controller={controller} presentation="auto">
      <PopoverContent<DateRequest>
        className="popover"
        aria-label={t('ui.pickDate')}
        align={align}
        sideOffset={6}
        container={container}
        initialFocus="[data-slot='calendar-day'][tabindex='0']"
        finalFocus="none"
      >
        {({ payload }) =>
          payload ? (
            <>
              <Month value={payload.value} max={payload.max} onPick={choose} />
              <div className="mt-2 flex justify-between">
                <Button variant="plain" onClick={() => choose(today())}>
                  {t('date.today')}
                </Button>
                {payload.clearable && payload.value ? (
                  <Button variant="plain" onClick={() => choose('')}>
                    {t('ui.clear')}
                  </Button>
                ) : null}
              </div>
            </>
          ) : null
        }
      </PopoverContent>
    </Popover>
  )
}

/** 单月日历。 */
function Month({
  value,
  max,
  onPick,
}: {
  value: string
  max?: string
  onPick: (iso: string) => void
}) {
  return (
    <Calendar
      className="month"
      value={value || null}
      max={max}
      onValueChange={(iso) => typeof iso === 'string' && onPick(iso)}
      onKeyDown={(e) => {
        // 在已选中的日期上按回车表示确认，日历本身不会为没有变化的值发出通知。
        if (e.key === 'Enter' && (e.target as HTMLElement).dataset.value === value) onPick(value)
      }}
      weekStartsOn={0}
      weekdayFormat="narrow"
      locale={languageTag()}
      showOutsideDays
      fixedWeeks
    >
      <div className="flex items-center justify-between pb-1">
        <CalendarHeading className="pl-2 text-base font-semibold" />
        <div className="flex">
          <CalendarPrevious className="btn btn-icon" aria-label={t('ui.previousMonth')}>
            <ChevronLeft aria-hidden />
          </CalendarPrevious>
          <CalendarNext className="btn btn-icon" aria-label={t('ui.nextMonth')}>
            <ChevronRight aria-hidden />
          </CalendarNext>
        </div>
      </div>
      <CalendarGrid>
        <CalendarWeekdays>{(index) => <CalendarWeekday index={index} />}</CalendarWeekdays>
        <CalendarWeeks>
          {/* 中文的日期格式带「日」字，格子里只写数字。 */}
          {({ date }) => <CalendarDay value={date}>{Number(date.slice(8))}</CalendarDay>}
        </CalendarWeeks>
      </CalendarGrid>
    </Calendar>
  )
}

interface DateFieldProps extends Omit<ComponentProps<'button'>, 'value' | 'onChange' | 'title'> {
  value: string
  onChange: (iso: string) => void
  max?: string
  clearable?: boolean
}

/** 表单里的日期，外观与输入框一致。 */
export function DateField({
  value,
  onChange,
  max,
  clearable = true,
  className,
  ...props
}: DateFieldProps) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className={cn('field', !value && 'text-muted-foreground', className)}
      onClick={async (e) => {
        const picked = await pickDate({ anchor: e.currentTarget, value, max, clearable })
        if (picked !== null) onChange(picked)
      }}
      {...props}
    >
      {value ? dayTitle(value) : t('ui.none')}
    </button>
  )
}
