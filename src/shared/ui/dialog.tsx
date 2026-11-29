import { Dialog as Radix } from 'radix-ui'
import { X } from 'lucide-react'
import { type ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  /** 正文，超出高度时在这里滚动。只有标题与说明的确认框可以不传。 */
  children?: ReactNode
  /**
   * 底部按钮区，固定在对话框底部，不随正文滚动。
   * start 在左侧：删除、归档这类次要或破坏性动作，以及出错信息；end 在右侧：取消在前，主要动作在最后。
   */
  footer?: { start?: ReactNode; end?: ReactNode }
  /** 最大宽度，默认 2xl。 */
  size?: 'md' | 'lg' | '2xl' | 'xl'
}

const sizeCls = {
  md: 'sm:max-w-md',
  lg: 'sm:max-w-2xl',
  '2xl': 'sm:max-w-3xl',
  xl: 'sm:max-w-[880px]',
}

/**
 * 对话框。打开时焦点落在带 data-autofocus 的元素上（新建表单的第一个字段、破坏性确认框的「取消」），
 * 没有时落在对话框本身：Tab 从正文第一个控件开始，回车不会误触按钮。关闭按钮排在 Tab 顺序的最后。
 * 不用 React 的 autoFocus：从下拉菜单里打开对话框时，菜单还没关，它的焦点陷阱会把焦点拉回菜单。
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = '2xl',
}: Props) {
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay
          data-slot="dialog-overlay"
          className="fixed inset-0 z-40 bg-overlay data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
        />
        <Radix.Content
          data-slot="dialog-content"
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            const content = e.currentTarget as HTMLElement
            ;(content.querySelector<HTMLElement>('[data-autofocus]') ?? content).focus()
          }}
          className={cn(
            'fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-xl border-[0.5px] border-border bg-popover text-popover-foreground shadow-dialog outline-none',
            ' data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
            sizeCls[size],
          )}
        >
          <div className="grid gap-1 px-6 pb-2 pr-16 pt-5">
            <Radix.Title className="text-base font-semibold text-foreground">{title}</Radix.Title>
            {description ? (
              <Radix.Description className="text-sm text-muted-foreground">
                {description}
              </Radix.Description>
            ) : null}
          </div>
          {children != null ? (
            <div className="overflow-y-auto px-6 pb-6 pt-2">{children}</div>
          ) : null}
          {footer ? (
            <div
              className={cn(
                'flex items-center gap-2 px-6 py-4',
                children != null && 'border-t-[0.5px] border-border',
              )}
            >
              {footer.start}
              <div className="ml-auto flex items-center gap-2">{footer.end}</div>
            </div>
          ) : null}
          <Radix.Close
            className="absolute right-5 top-5 rounded-md p-1 text-muted-foreground opacity-70 transition-opacity hover:bg-hover hover:opacity-100 focus-ring"
            aria-label="关闭"
          >
            <X className="size-[18px]" />
          </Radix.Close>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}
