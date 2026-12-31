import { Toast, ToastAction, ToastRegion, ToastTitle, createToaster } from '@ui-sdk/react/toast'

export const toaster = createToaster()

/** 通知出现的位置。 */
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
