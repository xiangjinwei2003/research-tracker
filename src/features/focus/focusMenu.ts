import { Check, ClockCounterClockwise, Timer, X } from '@/ui/icons'
import { useStore } from '@/data/store'
import { timerSubject } from '@/data/timer'
import { useUi } from '@/data/ui'
import { t } from '@/i18n'
import { duration } from '@/i18n/format'
import { today } from '@/lib/date'
import { discardFocus, finishFocus, FOCUS_MINUTES, startFocus } from '@/platform/focusSession'
import type { MenuGroups } from '@/ui'

/** 开始专注与补记。侧栏、回顾页共用。 */
export function focusMenu(): MenuGroups {
  const timer = useStore.getState().activeTimer
  if (timer) {
    return [
      {
        heading: timerSubject(timer) ?? t('focus.free'),
        items: [
          { label: t('focus.finish'), icon: Check, onSelect: finishFocus },
          { label: t('focus.discard'), icon: X, onSelect: discardFocus },
        ],
      },
    ]
  }
  return [
    {
      items: FOCUS_MINUTES.map((minutes) => ({
        label: duration(minutes),
        icon: Timer,
        onSelect: () => startFocus(minutes),
      })),
    },
    {
      items: [
        {
          label: t('focus.log'),
          icon: ClockCounterClockwise,
          onSelect: () => useUi.getState().open({ kind: 'log', date: today() }),
        },
      ],
    },
  ]
}
