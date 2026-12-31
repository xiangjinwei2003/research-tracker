import type { ConfirmQuestion } from './confirm-host'
import { overlays } from './overlays'

/** 询问一次，确认为 true，取消或关闭为 false。只用于不能撤销的操作。 */
export async function confirm(question: ConfirmQuestion): Promise<boolean> {
  const { ask } = await overlays()
  return ask(question)
}
