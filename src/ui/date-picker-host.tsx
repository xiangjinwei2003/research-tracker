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
import { languageTag, t } from '@/i18n'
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

/** 弹出月历。picked 为 null 表示没有选就关闭了。 */
export async function showDatePicker(
  request: DateRequest,
  { anchor, ...placement }: Placement & { anchor: HTMLElement },
): Promise<{ picked: string | null; pressedOutside: boolean }> {
  answer = null
  usePlacement.setState(placement)
  const { reason } = await controller.open({ payload: request, anchor })
  return { picked: answer, pressedOutside: reason === 'outside-press' || reason === 'focus-out' }
}

/** 全局唯一的月历弹层。 */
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
