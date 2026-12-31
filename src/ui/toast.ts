import { overlays } from './overlays'

interface ToastOptions {
  /** 通常是「撤销」。 */
  action?: { label: string; onSelect: () => void }
  /** 显示多久，单位毫秒，默认 5000。指针停在上面时不计时。 */
  duration?: number
}

/** 页面底部的通知。任何地方都可以调用。 */
export function toast(message: string, { action, duration = 5000 }: ToastOptions = {}): void {
  void overlays().then(({ toaster }) =>
    toaster(message, {
      duration,
      action: action && { label: action.label, onAction: () => action.onSelect() },
    }),
  )
}
