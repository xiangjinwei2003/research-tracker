import { GlassFilter } from './button'
import { DatePickerHost } from './date-picker'
import { HintHost } from './hint'
import { MenuHost } from './menu'
import { ConfirmHost } from './modal'
import { ToastHost } from './toast'

/** 全局各一份的弹层：菜单、月历、确认、通知、提示。在根部放一次。 */
export function UiHosts() {
  return (
    <>
      <MenuHost />
      <DatePickerHost />
      <ConfirmHost />
      <ToastHost />
      <HintHost />
      <GlassFilter />
    </>
  )
}
