import { Timer } from 'lucide-react'
import { useNow } from '@/data/clock'
import { useStore } from '@/data/store'
import { fmtCountdown, timerRemaining, timerSubject } from '@/data/timer'
import type { ActiveTimer } from '@/data/types'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { MenuButton } from '@/ui'
import { focusMenu } from './focusMenu'

/** 专注计时。侧栏里一直显示，窄窗口只在计时中显示在页面标题行。 */
export function FocusControl({ compact = false }: { compact?: boolean }) {
  const timer = useStore((s) => s.activeTimer)
  if (compact && !timer) return null
  return (
    <MenuButton
      label={(timer && timerSubject(timer)) ?? t('focus.start')}
      hintSide="right"
      side={compact ? 'bottom' : 'right'}
      className={compact ? 'btn btn-plain px-2' : 'rail-item text-muted-foreground'}
      items={focusMenu}
    >
      {timer ? <Countdown timer={timer} /> : <Timer aria-hidden />}
    </MenuButton>
  )
}

function Countdown({ timer }: { timer: ActiveTimer }) {
  const left = timerRemaining(timer, useNow(true))
  return (
    <span
      role="timer"
      className={cn(
        'num-rounded text-sm font-semibold',
        left <= 60_000 ? 'text-today' : 'text-success',
      )}
    >
      {fmtCountdown(left)}
    </span>
  )
}
