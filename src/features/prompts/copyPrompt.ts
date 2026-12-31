import { t } from '@/i18n'
import { toast } from '@/ui'

/** 复制到剪贴板。浏览器不允许写剪贴板时选中文字，由用户按 ⌘C。返回是否已复制。 */
export async function copyPrompt(text: string, area: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    toast(t('prompt.copied'))
    return true
  } catch {
    area?.focus()
    area?.select()
    toast(t('prompt.selected'))
    return false
  }
}
