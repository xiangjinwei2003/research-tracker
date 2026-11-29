import { toast as sonnerToast } from 'sonner'

export interface ToastOptions {
  message: string
  action?: { label: string; onClick: () => void }
  /** 自动关闭的时间，单位为毫秒，默认 6000。 */
  durationMs?: number
}

/**
 * 应用全局的提示，基于 Sonner。调用形式与应用此前使用的一致：
 *   toast({ message, action: { label, onClick } })
 * <Toaster /> 在 App.tsx 中挂载一次（来自 ui/sonner）。
 */
export function toast({ message, action, durationMs }: ToastOptions) {
  return sonnerToast(message, {
    duration: durationMs ?? 6000,
    action: action ? { label: action.label, onClick: () => action.onClick() } : undefined,
  })
}
