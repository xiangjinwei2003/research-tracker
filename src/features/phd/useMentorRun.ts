import { create } from 'zustand'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { createRunner } from '@/lib/run'
import { sampleError, type SampleFn } from '@/platform/sample'
import { toast } from '@/ui'
import { ReplyParseError, replyToReview, runReview } from './mentorRun'

/**
 * 导师评估与回复的运行状态（docs/tasks/2026-12-04_博士申请导师.md 第 3.1 节末段）。
 * 放在模块级的 store：一次评估要几分钟，用户会切到别的分区，页面卸载不中止，只有「停止」中止。
 * 完成后由这里保存进数据；不在博士申请分区时用通知告诉用户。
 */

/** 进度里显示的最近活动条数。 */
const RECENT_MAX = 5

interface RunError {
  message: string
  /** 解析失败时 Claude 的原始回复。 */
  raw?: string
}

interface MentorRunState {
  /** 正在进行的评估：已读的数量与最近的活动；汇总材料时 reads 为 null。 */
  review: { reads: number | null; recent: string[] } | null
  reviewError: RunError | null
  /** 正在回复的评估、目前为止的回答文字与最近一次读取。 */
  reply: { reviewId: string; text: string; activity: string | null } | null
  replyError: { reviewId: string; message: string } | null
  /** 当前账号或应用不能使用 Claude，这次打开期间隐藏导师功能。 */
  hidden: boolean
  /** 页面显示的评估；null 为最新一条。 */
  viewId: string | null
  view: (id: string | null) => void
  startReview: (sample: SampleFn) => Promise<void>
  stopReview: () => void
  sendReply: (sample: SampleFn, reviewId: string, text: string) => Promise<void>
  stopReply: () => void
}

const reviewRunner = createRunner()
const replyRunner = createRunner()

/** sample 的错误带 code，换成说明；其他错误照原样显示。 */
function describe(err: unknown): { error: RunError; fatal: boolean } {
  if (err instanceof ReplyParseError) {
    console.error('[research-tracker] 评估的回复没有通过校验。', err)
    return { error: { message: t('phd.badReply'), raw: err.raw }, fatal: false }
  }
  if (err instanceof Error) return { error: { message: reasonOf(err) }, fatal: false }
  const { message, fatal } = sampleError(err)
  return { error: { message }, fatal }
}

/** 不在博士申请分区时提示，带「查看」。 */
function notifyAway(message: string): void {
  const { tab, goTo } = useUi.getState()
  if (tab === 'phd') return
  toast(message, { action: { label: t('phd.view'), onSelect: () => goTo('phd') } })
}

export const useMentorRun = create<MentorRunState>()((set, get) => ({
  review: null,
  reviewError: null,
  reply: null,
  replyError: null,
  hidden: false,
  viewId: null,

  view: (id) => set({ viewId: id }),

  startReview: async (sample) => {
    if (get().review) return
    const run = reviewRunner.start()
    set({ review: { reads: null, recent: [] }, reviewError: null })
    try {
      const review = await runReview({
        sample,
        signal: run.signal,
        now: new Date(),
        onProgress: (p) => {
          if (!run.current() || p.phase === 'gathering') return
          const recent = get().review?.recent ?? []
          set({
            review: {
              reads: p.reads,
              recent: p.activity ? [...recent, p.activity].slice(-RECENT_MAX) : recent,
            },
          })
        },
      })
      if (!run.current()) return
      useStore.getState().addReview(review)
      set({ review: null, viewId: null })
      notifyAway(t('phd.finished'))
    } catch (err) {
      // 停止后 sample 可能抛出别的错误（工具被中止等），用户已主动停止，不再提示。
      if (!run.current()) return
      const { error, fatal } = describe(err)
      set({ review: null, reviewError: error, hidden: get().hidden || fatal })
      notifyAway(error.message)
    }
  },

  stopReview: () => {
    reviewRunner.stop()
    set({ review: null })
  },

  sendReply: async (sample, reviewId, text) => {
    const body = text.trim()
    if (!body || get().reply) return
    const { appendReviewTurn } = useStore.getState()
    // 先写入用户这一条：回答失败或被停止时也保留。
    appendReviewTurn(reviewId, { role: 'user', text: body, at: new Date().toISOString() })
    const review = useStore.getState().reviews.find((r) => r.id === reviewId)
    if (!review) throw new Error(`[research-tracker] 找不到评估 ${reviewId}`)
    const run = replyRunner.start()
    set({ reply: { reviewId, text: '', activity: null }, replyError: null })
    const progress = (patch: { text: string } | { activity: string }) => {
      const reply = get().reply
      if (run.current() && reply) set({ reply: { ...reply, ...patch } })
    }
    try {
      const answer = await replyToReview({
        sample,
        review,
        signal: run.signal,
        onText: (partial) => progress({ text: partial }),
        onActivity: (activity) => progress({ activity }),
      })
      if (!run.current()) return
      appendReviewTurn(reviewId, { role: 'mentor', text: answer, at: new Date().toISOString() })
      set({ reply: null })
    } catch (err) {
      if (!run.current()) return
      const { error, fatal } = describe(err)
      set({
        reply: null,
        replyError: { reviewId, message: error.message },
        hidden: get().hidden || fatal,
      })
    }
  },

  stopReply: () => {
    replyRunner.stop()
    set({ reply: null })
  },
}))
