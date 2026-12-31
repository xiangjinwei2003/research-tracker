import { create } from 'zustand'
import { useStore } from '@/data/store'
import { buildSnapshot } from '@/data/calendarSnapshot'
import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { getDesktop } from '@/platform/desktop'
import {
  curlRequest,
  readCalendarFile,
  writeCalendarFile,
  type HttpResult,
} from '@/platform/calendarDesktop'
import { toast } from '@/ui'

/**
 * 苹果日历订阅：`projects` 变化时（防抖后）把任务快照上传到 /api/calendar/:id，服务端生成 /api/calendar/:id.ics，供日历轮询。
 *
 * token 和写入密钥保存在项目 Schema 与 JSON 导出之外：
 * 网页版在单独的 localStorage 键里，桌面版在数据目录的 calendar-sync.json。
 * 网页版用同源 fetch 上传，桌面版的页面不能访问网络，用 curl 上传到生产域名（见 platform/calendarDesktop.ts）。
 */

export const CALENDAR_SYNC_KEY = 'research-tracker.calendar-sync'
const DEBOUNCE_MS = 3000
/** 服务端数据在最后一次读写 180 天后过期。应用启动时即使没有变化，也至少按这个间隔上传一次，使没有被日历轮询的地址在应用使用期间保持有效。 */
const FORCE_AFTER_MS = 7 * 24 * 60 * 60 * 1000

interface Settings {
  enabled: boolean
  /** 订阅 URL 中的读取 token。 */
  id: string
  /** 写入密钥；服务端只保存它的 SHA-256。 */
  key: string
  /** 最近一次上传成功的毫秒时间戳（Epoch）。 */
  lastSyncAt: number | null
  /** 最近一次上传内容的 SHA-256；内容相同时不再发送。 */
  uploadedHash: string | null
  /** 服务端返回的 .ics 的 https URL。它的主机可能与当前页面不同（未启用保护的生产域名）。 */
  icsUrl: string | null
}

export type SyncPhase = 'off' | 'syncing' | 'ok' | 'error' | 'unconfigured'

interface SyncState {
  settings: Settings | null
  phase: SyncPhase
  /** 最近一次失败的原因；未配置时为缺少的内容。 */
  error: string | null
}

export const useCalendarSync = create<SyncState>(() => ({
  settings: null,
  phase: 'off',
  error: null,
}))

/** 订阅设置的存储与请求的发送，网页版与桌面版各一套。 */
interface CalendarBackend {
  load(): Promise<string | null>
  save(text: string): Promise<void>
  request(method: 'PUT' | 'DELETE', s: Settings, body?: string): Promise<HttpResult>
}

const webBackend: CalendarBackend = {
  load: async () => localStorage.getItem(CALENDAR_SYNC_KEY),
  save: async (text) => localStorage.setItem(CALENDAR_SYNC_KEY, text),
  request: async (method, s, body) => {
    const res = await fetch(`/api/calendar/${s.id}`, {
      method,
      headers: {
        authorization: `Bearer ${s.key}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body,
    })
    return { status: res.status, text: await res.text() }
  },
}

const desktopBackend: CalendarBackend = {
  load: readCalendarFile,
  save: writeCalendarFile,
  request: (method, s, body) => curlRequest(method, s.id, s.key, body),
}

function backend(): CalendarBackend {
  return getDesktop() ? desktopBackend : webBackend
}

/** 只认完整的设置；缺少 id 或 key 时当作没有设置。 */
export function parseCalendarSettings(raw: string | null): Settings | null {
  if (!raw) return null
  try {
    const s = JSON.parse(raw) as Partial<Settings>
    if (typeof s.id !== 'string' || typeof s.key !== 'string') return null
    return {
      enabled: s.enabled === true,
      id: s.id,
      key: s.key,
      lastSyncAt: typeof s.lastSyncAt === 'number' ? s.lastSyncAt : null,
      uploadedHash: typeof s.uploadedHash === 'string' ? s.uploadedHash : null,
      icsUrl: typeof s.icsUrl === 'string' ? s.icsUrl : null,
    }
  } catch {
    return null
  }
}

function saveSettings(s: Settings): void {
  useCalendarSync.setState({ settings: s })
  backend()
    .save(JSON.stringify(s))
    .catch((err: unknown) => toast(t('calendar.unsaved', { reason: reasonOf(err) })))
}

/** 32 个随机字节，base64url 编码（43 个字符，256 位）。 */
function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function webcalUrl(icsUrl: string): string {
  return icsUrl.replace(/^https?:/, 'webcal:')
}

export type Outcome =
  | { kind: 'ok'; icsUrl?: string }
  | { kind: 'unconfigured'; message: string }
  | { kind: 'error'; message: string }

/** HTTP 结果换成同步状态。网页版与桌面版共用。 */
export function outcomeOf(method: 'PUT' | 'DELETE', res: HttpResult): Outcome {
  const json = (): Record<string, unknown> => {
    try {
      const v = JSON.parse(res.text) as unknown
      return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
    } catch {
      // 不是 JSON（例如平台的 404 页面），下面只报状态码。
      return {}
    }
  }
  if (res.status >= 200 && res.status < 300) {
    if (method === 'DELETE') return { kind: 'ok' }
    const url = json().url
    if (typeof url !== 'string') return { kind: 'error', message: t('calendar.noUrl') }
    return { kind: 'ok', icsUrl: url }
  }
  const info = json()
  const error = typeof info.error === 'string' ? info.error : undefined
  const message = typeof info.message === 'string' ? info.message : undefined
  if (res.status === 503 && error === 'storage-not-configured') {
    return { kind: 'unconfigured', message: message ?? t('calendar.noStorage') }
  }
  const detail = message ?? error
  return { kind: 'error', message: [`HTTP ${res.status}`, detail].filter(Boolean).join(' ') }
}

async function call(method: 'PUT' | 'DELETE', s: Settings, body?: string): Promise<Outcome> {
  try {
    return outcomeOf(method, await backend().request(method, s, body))
  } catch (err) {
    return { kind: 'error', message: reasonOf(err) }
  }
}

/** 已显示过失败提示时为 true；下一次成功后重置。 */
let failureNotified = false
let timer: ReturnType<typeof setTimeout> | null = null

/**
 * 上传、删除、更换地址排成一列，前一个完成才开始下一个，每一个开始时重新读取设置。
 * 否则关闭同步时正在进行的上传会在删除之后到达，服务端又留下一份数据。
 */
let queue: Promise<void> = Promise.resolve()
function inOrder(step: () => Promise<void>): Promise<void> {
  const next = queue.then(step)
  queue = next.catch(() => undefined)
  return next
}

/** 已排队、还没开始的上传。期间的改动由它一起带上，不再排第二个。 */
let queuedSync: Promise<void> | null = null

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

function report(o: Outcome, uploadedHash: string): void {
  if (o.kind === 'ok') {
    failureNotified = false
    const s = useCalendarSync.getState().settings
    if (s)
      saveSettings({ ...s, lastSyncAt: Date.now(), uploadedHash, icsUrl: o.icsUrl ?? s.icsUrl })
    useCalendarSync.setState({ phase: 'ok', error: null })
  } else if (o.kind === 'unconfigured') {
    useCalendarSync.setState({ phase: 'unconfigured', error: o.message })
  } else {
    useCalendarSync.setState({ phase: 'error', error: o.message })
    if (!failureNotified) {
      failureNotified = true
      toast(t('calendar.syncFailed', { reason: o.message }))
    }
  }
}

function cancelTimer(): void {
  if (timer !== null) clearTimeout(timer)
  timer = null
}

/** 上传当前快照。与最近一次成功上传的内容相同时跳过，除非指定 `force`。 */
export function syncNow(force = false): Promise<void> {
  cancelTimer()
  if (queuedSync && !force) return queuedSync
  const own = inOrder(async () => {
    if (queuedSync === own) queuedSync = null
    await upload(force)
  })
  queuedSync = own
  return own
}

async function upload(force: boolean): Promise<void> {
  const s = useCalendarSync.getState().settings
  if (!s?.enabled) return
  const body = JSON.stringify(buildSnapshot(useStore.getState()))
  const hash = await sha256Hex(body)
  if (!force && hash === s.uploadedHash) {
    useCalendarSync.setState({ phase: 'ok', error: null })
    return
  }
  useCalendarSync.setState({ phase: 'syncing' })
  report(await call('PUT', s, body), hash)
}

function schedule(): void {
  if (!useCalendarSync.getState().settings?.enabled) return
  cancelTimer()
  timer = setTimeout(() => void syncNow(), DEBOUNCE_MS)
}

/** 删除 `s` 在服务端的数据。503 表示存储从未配置，无处可存，视为已完成。 */
async function deleteRemote(s: Settings): Promise<boolean> {
  const o = await call('DELETE', s)
  if (o.kind === 'error') {
    const error = t('calendar.deleteFailed', { reason: o.message })
    useCalendarSync.setState({ phase: 'error', error })
    toast(error)
    return false
  }
  return true
}

const freshSettings = (enabled: boolean): Settings => ({
  enabled,
  id: randomToken(),
  key: randomToken(),
  lastSyncAt: null,
  uploadedHash: null,
  icsUrl: null,
})

export async function enableSync(): Promise<void> {
  const cur = useCalendarSync.getState().settings
  saveSettings(cur ? { ...cur, enabled: true, uploadedHash: null } : freshSettings(true))
  await syncNow(true)
}

/** 关闭时删除服务端的副本，保留地址以便以后使用。 */
export function disableSync(): Promise<void> {
  cancelTimer()
  return inOrder(async () => {
    const s = useCalendarSync.getState().settings
    if (!s || !(await deleteRemote(s))) return
    saveSettings({ ...s, enabled: false, lastSyncAt: null, uploadedHash: null, icsUrl: null })
    useCalendarSync.setState({ phase: 'off', error: null })
  })
}

/** 使旧地址失效：删除它在服务端的数据，然后生成新地址。 */
export async function regenerate(): Promise<void> {
  await inOrder(async () => {
    const s = useCalendarSync.getState().settings
    if (!s || !(await deleteRemote(s))) return
    saveSettings(freshSettings(s.enabled))
  })
  await syncNow(true)
}

let started = false

/**
 * 应用启动时调用一次（在桌面版启动流程之后，以便选中正确的后端）。
 * 读取订阅设置，订阅项目改动，开启时同步一次。设置读不出时报错并保持关闭。
 */
export function startCalendarSync(): void {
  if (started) return
  started = true
  useStore.subscribe((state, prev) => {
    if (state.projects !== prev.projects || state.inbox !== prev.inbox) schedule()
  })
  backend()
    .load()
    .then(
      (raw) => {
        const s = parseCalendarSettings(raw)
        useCalendarSync.setState({ settings: s })
        if (s?.enabled)
          void syncNow(s.lastSyncAt === null || Date.now() - s.lastSyncAt > FORCE_AFTER_MS)
      },
      (err: unknown) => {
        useCalendarSync.setState({
          phase: 'error',
          error: t('calendar.unreadable', { reason: reasonOf(err) }),
        })
      },
    )
}
