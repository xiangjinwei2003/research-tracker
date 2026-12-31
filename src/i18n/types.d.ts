import 'i18next'
import type zh from './zh.json'

declare module 'i18next' {
  /** 键按中文字典检查，写错的键不能通过编译。 */
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: { translation: typeof zh }
  }
}
