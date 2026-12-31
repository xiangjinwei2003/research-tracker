import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  createConfirm,
} from '@ui-sdk/react/alert-dialog'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'

export interface ConfirmQuestion {
  title: string
  /** 只写标题没有说明的后果，没有就不写。 */
  description?: string
  confirmLabel: string
  /** 不可撤销的操作用红色按钮。 */
  danger?: boolean
}

export const ask = createConfirm<ConfirmQuestion>()

/** 全局唯一的确认框。 */
export function ConfirmHost() {
  return (
    <AlertDialog controller={ask.controller}>
      <AlertDialogBackdrop className="backdrop" />
      <AlertDialogContent<ConfirmQuestion> className="dialog dialog-confirm">
        {({ payload }) =>
          payload ? (
            <>
              <AlertDialogTitle>{payload.title}</AlertDialogTitle>
              {payload.description ? (
                <AlertDialogDescription className="mt-1 text-sm text-muted-foreground">
                  {payload.description}
                </AlertDialogDescription>
              ) : null}
              <div className="mt-5 flex gap-2 *:flex-1">
                <AlertDialogClose className="btn">{t('ui.cancel')}</AlertDialogClose>
                <AlertDialogClose
                  value="confirm"
                  className={cn('btn', payload.danger ? 'btn-destroy' : 'btn-primary')}
                >
                  {payload.confirmLabel}
                </AlertDialogClose>
              </div>
            </>
          ) : null
        }
      </AlertDialogContent>
    </AlertDialog>
  )
}
