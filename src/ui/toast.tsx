import { Toast, ToastAction, ToastRegion, ToastTitle, createToaster } from '@ui-sdk/react/toast'

const toaster = createToaster()

interface ToastOptions {
  /** 通常是「撤销」。 */
  action?: { label: string; onSelect: () => void }
  /** 显示多久，单位毫秒，默认 5000。指针停在上面时不计时。 */
  duration?: number
}

/** 页面底部的通知。任何地方都可以调用。 */
export function toast(message: string, { action, duration = 5000 }: ToastOptions = {}): void {
  toaster(message, {
    duration,
    action: action && { label: action.label, onAction: () => action.onSelect() },
  })
}

export function ToastHost() {
  return (
    <ToastRegion toaster={toaster} side="bottom" align="end" className="toast-region">
      {() => (
        <Toast className="toast">
          <ToastTitle />
          <ToastAction className="btn btn-plain" />
        </Toast>
      )}
    </ToastRegion>
  )
}
