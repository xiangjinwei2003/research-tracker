import i18next from 'i18next'
import { useSyncExternalStore } from 'react'
import { createPreference } from '@/lib/preference'
import en from './en.json'
import zh from './zh.json'

/**
 * 中英双语。文案都在 zh.json 与 en.json，两份的键一致（dictionary.test.ts 检查）。
 *
 * 组件与普通函数都直接调用 `t(键, 变量)`，不需要 hook：切换语言时 app/App.tsx 按语言重新挂载整个界面。
 * 模块顶层不要调用 `t`，那时取到的文字不会随语言更新。
 */
export const LOCALES = { zh: '中文', en: 'English' } as const
export type Locale = keyof typeof LOCALES

const HTML_LANG: Record<Locale, string> = { zh: 'zh-CN', en: 'en' }

/** 没有手动选过时按浏览器的语言。 */
function fromBrowser(): Locale {
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

const preference = createPreference<Locale>('research-tracker.locale', {
  parse: (raw) => (raw === 'zh' || raw === 'en' ? raw : fromBrowser()),
  format: (value) => value,
})

// 资源随代码一起加载，init 同步完成，返回的 Promise 不需要等待。
void i18next.init({
  resources: { zh: { translation: zh }, en: { translation: en } },
  lng: preference.get(),
  fallbackLng: false,
  interpolation: { escapeValue: false },
  initAsync: false,
})

export const t = i18next.t

export const locale = (): Locale => preference.get()

/** Intl 与 `<html lang>` 使用的语言标记。 */
export const languageTag = (): string => HTML_LANG[locale()]

export function setLocale(next: Locale): void {
  if (next === locale()) return
  // 先换字典再通知订阅者，重新渲染时 t 已经是新的语言。
  void i18next.changeLanguage(next)
  preference.set(next)
  applyToDocument()
}

export const subscribeLocale = preference.subscribe

export function useLocale(): Locale {
  return useSyncExternalStore(preference.subscribe, locale, locale)
}

/** 字体、断行与读屏发音都读 `<html lang>`。 */
function applyToDocument(): void {
  if (typeof document === 'undefined' || !document.documentElement) return
  document.documentElement.lang = languageTag()
  document.title = t('app.name')
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('app.description'))
}

applyToDocument()
