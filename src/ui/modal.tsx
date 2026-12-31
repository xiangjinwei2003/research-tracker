import { useState, type ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  createConfirm,
} from '@ui-sdk/react/alert-dialog'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { t } from '@/i18n'

type Render = ReactNode | ((close: () => void) => ReactNode)

interface ModalProps {
  title: string
  /** 关闭动画播完之后调用，这时再卸载。 */
  onClose: () => void
  /** 标题行右侧、关闭按钮左边的操作。 */
  actions?: Render
  footer?: Render
  size?: 'sm' | 'md' | 'lg'
  /** 有未保存的内容时传 false，此时只有按钮能关闭。 */
  dismissible?: boolean
  className?: string
  children: Render
}

const WIDTH = { sm: '400px', md: '520px', lg: '760px' }

/**
 * 对话框：挂载即打开，`close` 先播放离开动画再调用 `onClose`。触屏小屏自动变为底部面板。
 * 初始焦点：带 `data-autofocus` 的元素，没有时由组件库决定（触屏不聚焦输入框，避免弹出键盘）。
 */
export function Modal({
  title,
  onClose,
  actions,
  footer,
  size = 'md',
  dismissible = true,
  className,
  children,
}: ModalProps) {
  const [open, setOpen] = useState(true)
  const close = () => setOpen(false)
  const render = (node: Render) => (typeof node === 'function' ? node(close) : node)
  const foot = render(footer)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && close()}
      onOpenChangeComplete={(next) => !next && onClose()}
      dismissible={dismissible}
      presentation="auto"
    >
      <DialogBackdrop className="backdrop" />
      <DialogContent
        className={cn('dialog', className)}
        style={{ '--dialog-w': WIDTH[size] } as React.CSSProperties}
        initialFocus={initialFocus}
      >
        <header>
          <DialogTitle>{title}</DialogTitle>
          {render(actions)}
          <DialogClose className="btn btn-icon" aria-label={t('ui.close')}>
            <X aria-hidden />
          </DialogClose>
        </header>
        <div className="dialog-body">{render(children)}</div>
        {foot ? <footer>{foot}</footer> : null}
      </DialogContent>
    </Dialog>
  )
}

function initialFocus(): HTMLElement | null {
  const dialogs = document.querySelectorAll<HTMLElement>('.dialog[data-open]')
  const current = dialogs[dialogs.length - 1]
  if (!current) return null
  const marked = matchMedia('(pointer: coarse)').matches
    ? null
    : current.querySelector<HTMLElement>('[data-autofocus]')
  return marked ?? current
}

interface ConfirmQuestion {
  title: string
  /** 只写标题没有说明的后果，没有就不写。 */
  description?: string
  confirmLabel: string
  /** 不可撤销的操作用红色按钮。 */
  danger?: boolean
}

const ask = createConfirm<ConfirmQuestion>()

/** 询问一次，确认为 true，取消或关闭为 false。只用于不能撤销的操作。 */
export function confirm(question: ConfirmQuestion): Promise<boolean> {
  return ask(question)
}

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
