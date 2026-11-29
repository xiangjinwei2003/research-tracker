/** 倒计时结束提醒：一声短提示音加一条系统通知，使专注时段结束时即使当前标签页不在前台也能被注意到。应用内的提示无论如何都会触发，本模块负责在用户离开页面时送达提醒。 */

import { LOGO_URL } from '@/shared/lib/logo'
import { getDesktop } from './desktop'

const PREF_KEY = 'rt-focus-reminder'

export function reminderEnabled(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== '0'
  } catch {
    // 无法读取偏好设置（隐私模式）：提醒保持开启，这是更安全的默认值，
    // 漏掉一次提醒比多一次提醒更糟。
    return true
  }
}

export function setReminderEnabled(on: boolean): void {
  try {
    localStorage.setItem(PREF_KEY, on ? '1' : '0')
  } catch (err) {
    console.warn('[research-tracker] 提醒开关未能保存，下次打开会恢复默认。', err)
  }
}

/* 提示音（Web Audio，不用音频资源） */

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext }

let ctx: AudioContext | null = null

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) ctx = new Ctor()
  // 自动播放策略会使新建的上下文保持在 'suspended' 状态，直到出现用户手势。
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** 在开始倒计时的点击事件中解锁音频。否则 30 分钟后的提示音会被自动播放策略拦截，并且没有任何提示。 */
export function primeChime(): void {
  audioContext()
}

/** 两个轻柔的下行音，能被听到但不刺耳。 */
export function playChime(): void {
  const ac = audioContext()
  if (!ac) {
    console.warn('[research-tracker] 此浏览器不支持 Web Audio，专注结束不会响铃。')
    return
  }
  const t0 = ac.currentTime
  for (const [i, freq] of [880, 1174.66].entries()) {
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    const at = t0 + i * 0.18
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.16, at + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6)
    osc.connect(gain)
    gain.connect(ac.destination)
    osc.start(at)
    osc.stop(at + 0.65)
  }
}

/* 系统通知 */

export type NotifyState = NotificationPermission | 'unsupported'

export function notifyState(): NotifyState {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

/**
 * 在用户手势中请求一次权限。返回得到的（或已有的）状态。
 * 桌面版用 desktop 能力的 notifications 权限；已允许或已拒绝时不再弹窗。
 */
export async function requestNotifyPermission(): Promise<NotifyState> {
  const desktop = getDesktop()
  if (desktop) {
    const states = await desktop.permissions.request(['notifications']).catch(() => null)
    const state = states?.notifications
    return state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'default'
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  return await Notification.requestPermission()
}

export function notifyFocusDone(body: string): void {
  const desktop = getDesktop()
  if (desktop) {
    desktop.notification.show({ body: `专注完成：${body}`.slice(0, 300) }).catch((err) => {
      console.warn(
        '[research-tracker] 系统通知没有发出（可能未允许通知权限），已改用页面内提示。',
        err,
      )
    })
    return
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  try {
    // `tag` 使重复的通知合并，而不是每个专注记录堆叠一条横幅。
    new Notification('专注完成', { body, tag: 'rt-focus-done', icon: LOGO_URL })
  } catch (err) {
    // Android Chrome 只允许通过 service worker 发送通知。
    console.warn('[research-tracker] 系统通知发送失败，已改用页面内提示。', err)
  }
}
