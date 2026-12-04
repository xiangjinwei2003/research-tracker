import { create } from 'zustand'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { toast } from '@/shared/lib/toast'
import type { SampleFn } from '@/platform/sample'
import { mentorErrorMessage } from './mentorPrompt'
import { ReplyParseError, replyToReview, runReview } from './mentorRun'

/**
 * 导师评估与回复的运行状态（docs/tasks/2026-12-04_博士申请导师.md 第 3.1 节末段）。
 * 放在模块级的 store：一次评估要几分钟，用户会切到别的分区，页面卸载不中止，只有「停止」中止。
 * 完成后由这里保存进数据；不在博士申请分区时用 toast 提示，带「查看」。
 */

/** 进度里显示的最近活动条数。 */
const RECENT_MAX = 8

type ReviewRunPhase =
  { phase: 'idle' } | { phase: 'gathering' } | { phase: 'reading'; recent: string[]; reads: number }

interface RunError {
  message: string
  /** 解析失败时 Claude 的原始回复。 */
  raw?: string
}

interface MentorRunState {
  review: ReviewRunPhase
  reviewError: RunError | null
  /** 正在回复的评估、目前为止的回答文字与最近一次读取。 */
  reply: { reviewId: string; text: string; activity: string | null } | null
  replyError: { reviewId: string; message: string } | null
  /** 当前账号或应用不能使用 Claude（mentorErrorMessage 的 hide），这次打开期间隐藏导师功能。 */
  hidden: boolean
  /** 页面显示的评估；null 为最新一条。 */
  viewId: string | null
  view: (id: string | null) => void
  startReview: (sample: SampleFn) => Promise<void>
  stopReview: () => void
  sendReply: (sample: SampleFn, reviewId: string, text: string) => Promise<void>
  stopReply: () => void
}

let reviewCtl: AbortController | null = null
let replyCtl: AbortController | null = null

/** sample 的错误带 code；cancelled 返回 null。其他错误照原样显示。 */
function describe(err: unknown): { error: RunError | null; hide: boolean } {
  const { code, reason } = (err ?? {}) as { code?: unknown; reason?: unknown }
  if (typeof code === 'string') {
    const shown = mentorErrorMessage(code, typeof reason === 'string' ? reason : undefined)
    return shown
      ? { error: { message: shown.message }, hide: shown.hide }
      : { error: null, hide: false }
  }
  if (err instanceof ReplyParseError)
    return { error: { message: err.message, raw: err.raw }, hide: false }
  return { error: { message: err instanceof Error ? err.message : String(err) }, hide: false }
}

/** 不在博士申请分区时提示，带「查看」。 */
function notifyAway(message: string): void {
  if (useUi.getState().tab === 'phd') return
  toast({ message, action: { label: '查看', onClick: () => useUi.getState().goTo('phd') } })
}

export const useMentorRun = create<MentorRunState>()((set, get) => ({
  review: { phase: 'idle' },
  reviewError: null,
  reply: null,
  replyError: null,
  hidden: false,
  viewId: null,

  view: (id) => set({ viewId: id }),

  startReview: async (sample) => {
    if (get().review.phase !== 'idle') return
    const controller = new AbortController()
    reviewCtl = controller
    set({ review: { phase: 'gathering' }, reviewError: null })
    try {
      const review = await runReview({
        sample,
        signal: controller.signal,
        now: new Date(),
        onProgress: (p) => {
          if (reviewCtl !== controller) return
          if (p.phase === 'gathering') {
            set({ review: { phase: 'gathering' } })
            return
          }
          const prev = get().review
          const recent = prev.phase === 'reading' ? prev.recent : []
          set({
            review: {
              phase: 'reading',
              recent: p.activity ? [...recent, p.activity].slice(-RECENT_MAX) : recent,
              reads: p.reads,
            },
          })
        },
      })
      useStore.getState().addReview(review)
      set({ viewId: null })
      notifyAway('评估已完成')
    } catch (err) {
      // 停止后 sample 可能抛出 cancelled 以外的错误（工具被中止等），用户已主动停止，不再提示。
      if (controller.signal.aborted) return
      const { error, hide } = describe(err)
      set({ reviewError: error, hidden: get().hidden || hide })
      if (error) notifyAway(error.message)
    } finally {
      if (reviewCtl === controller) reviewCtl = null
      set({ review: { phase: 'idle' } })
    }
  },

  stopReview: () => reviewCtl?.abort(),

  sendReply: async (sample, reviewId, text) => {
    const body = text.trim()
    if (!body || get().reply) return
    const store = useStore.getState()
    // 先写入用户这一条：回答失败或被停止时也保留。
    store.appendReviewTurn(reviewId, { role: 'user', text: body, at: new Date().toISOString() })
    const review = useStore.getState().reviews.find((r) => r.id === reviewId)
    if (!review) throw new Error(`找不到评估 ${reviewId}`)
    const controller = new AbortController()
    replyCtl = controller
    set({ reply: { reviewId, text: '', activity: null }, replyError: null })
    try {
      const answer = await replyToReview({
        sample,
        review,
        signal: controller.signal,
        onText: (partial) => {
          const cur = get().reply
          if (replyCtl === controller && cur) set({ reply: { ...cur, text: partial } })
        },
        onActivity: (label) => {
          const cur = get().reply
          if (replyCtl === controller && cur) set({ reply: { ...cur, activity: label } })
        },
      })
      useStore
        .getState()
        .appendReviewTurn(reviewId, { role: 'mentor', text: answer, at: new Date().toISOString() })
    } catch (err) {
      if (controller.signal.aborted) return
      const { error, hide } = describe(err)
      if (error) set({ replyError: { reviewId, message: error.message } })
      if (hide) set({ hidden: true })
    } finally {
      if (replyCtl === controller) replyCtl = null
      set({ reply: null })
    }
  },

  stopReply: () => replyCtl?.abort(),
}))
