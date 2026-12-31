import { ConfirmHost } from './confirm-host'
import { DatePickerHost } from './date-picker-host'
import { MenuHost } from './menu-host'
import { ToastHost } from './toast-host'

export { ask } from './confirm-host'
export { showDatePicker } from './date-picker-host'
export { showMenu } from './menu-host'
export { toaster } from './toast-host'

/** 全局各一份的弹层：菜单、月历、确认、通知。 */
export function OverlayHosts() {
  return (
    <>
      <MenuHost />
      <DatePickerHost />
      <ConfirmHost />
      <ToastHost />
    </>
  )
}
