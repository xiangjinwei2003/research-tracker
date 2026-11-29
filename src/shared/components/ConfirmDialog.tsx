import { Dialog } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel: string
  destructive?: boolean
  onConfirm: () => void
}

/**
 * 页面内的确认框。Artifact 里 confirm() 不弹窗并直接返回 false，
 * 网页版与桌面版都用这个组件。
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
}: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      size="md"
      footer={{
        end: (
          <>
            {/* 破坏性确认时焦点落在「取消」，回车不会直接执行。 */}
            <Button
              variant="ghost"
              data-autofocus={destructive || undefined}
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button
              variant={destructive ? 'danger' : 'primary'}
              data-autofocus={!destructive || undefined}
              onClick={() => {
                onOpenChange(false)
                onConfirm()
              }}
            >
              {confirmLabel}
            </Button>
          </>
        ),
      }}
    />
  )
}
