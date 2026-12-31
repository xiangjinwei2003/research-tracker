import { useStore } from '@/data/store'
import { REVIEW_READS_MAX, type MentorReview } from '@/data/types'
import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { uid } from '@/lib/id'
import { readSettings, type Goal } from '@/platform/settings'
import { readPlanFolder, workspaceRoots } from '@/platform/workspace'
import type { SampleFn } from '@/platform/sample'
import {
  evidenceCounts,
  evidenceProblems,
  formatEvidence,
  gatherEvidence,
  planSection,
} from './mentorEvidence'
import {
  MENTOR_MODEL,
  buildReplyTurns,
  buildReviewInput,
  extractLastJson,
  parseMentorResult,
} from './mentorPrompt'
import { buildMentorTools } from './mentorTools'

/**
 * 一次评估与一次回复的流程（第 3.1 节、第 3.6 节）。不写 store：评估由调用方保存，回复由调用方写进对话。
 * sample 的错误（带 code 的对象）原样抛出，由调用方用 sampleError 显示。
 */

const DAY_MS = 24 * 60 * 60 * 1000

export type ReviewProgress =
  { phase: 'gathering' } | { phase: 'reading'; activity: string | null; reads: number }

/** 回复取不出 JSON 或校验不通过：raw 是 Claude 的原始回复，要显示给用户。 */
export class ReplyParseError extends Error {
  raw: string
  constructor(message: string, raw: string) {
    super(message)
    this.name = 'ReplyParseError'
    this.raw = raw
  }
}

async function requireGoal(): Promise<{ goal: Goal; planDir?: string }> {
  const settings = await readSettings()
  if (!settings.goal) throw new Error(t('phd.needGoal'))
  return { goal: settings.goal, planDir: settings.planDir }
}

/** 导师读不到原文就给不出 R2 要的意见，这里不降级为不带工具的调用。 */
async function requireTools(sample: SampleFn): Promise<void> {
  const limits = await sample.limits()
  if (!limits.tools) throw new Error(t('ai.noTools'))
}

const SAMPLE_OPTIONS = { model: MENTOR_MODEL, modelTier: 'complex', effort: 'high' } as const

export async function runReview(i: {
  sample: SampleFn
  signal: AbortSignal
  onProgress: (p: ReviewProgress) => void
  now: Date
}): Promise<MentorReview> {
  const { sample, signal, now } = i
  const { goal, planDir } = await requireGoal()
  await requireTools(sample)
  i.onProgress({ phase: 'gathering' })
  const from = new Date(now.getTime() - 7 * DAY_MS)
  const st = useStore.getState()
  const evidence = await gatherEvidence({
    now,
    from,
    store: {
      projects: st.projects,
      inbox: st.inbox,
      sessions: st.sessions,
      notes: st.notes,
      reviews: st.reviews,
    },
    planDir,
    signal,
  })
  const input = buildReviewInput({ goal, now, from, evidence: formatEvidence(evidence) })
  const reads: string[] = []
  i.onProgress({ phase: 'reading', activity: null, reads: 0 })
  const tools = buildMentorTools({
    fromMs: from.getTime(),
    toMs: now.getTime(),
    onActivity: (label) => {
      reads.push(label)
      i.onProgress({ phase: 'reading', activity: label, reads: reads.length })
    },
  })
  const answer = await sample(input, { ...SAMPLE_OPTIONS, tools, signal })
  let result: MentorReview['result']
  try {
    result = parseMentorResult(extractLastJson(answer.text))
  } catch (err) {
    throw new ReplyParseError(reasonOf(err), answer.text)
  }
  return {
    id: uid(),
    createdAt: now.toISOString(),
    from: from.toISOString(),
    model: answer.modelApplied ?? null,
    tier: answer.modelTierApplied,
    sources: {
      planDir: evidence.plan.kind === 'found' ? evidence.plan.name : null,
      ...evidenceCounts(evidence),
      reads: reads.slice(0, REVIEW_READS_MAX),
      problems: evidenceProblems(evidence),
    },
    result,
    thread: [],
  }
}

/**
 * 回复一条评估：review.thread 的最后一条是用户刚发的。同样的模型参数和工具，工具的评估范围用这条评估的范围。
 * 返回回答的原文。
 */
export async function replyToReview(i: {
  sample: SampleFn
  review: MentorReview
  signal: AbortSignal
  onText: (text: string) => void
  onActivity: (label: string) => void
  now?: Date
}): Promise<string> {
  const { sample, review, signal } = i
  const { goal, planDir } = await requireGoal()
  await requireTools(sample)
  const plan = await readPlanFolder(planDir, await workspaceRoots())
  const turns = buildReplyTurns({
    review,
    goal,
    planSection: planSection(plan),
    now: i.now ?? new Date(),
  })
  const tools = buildMentorTools({
    fromMs: new Date(review.from).getTime(),
    toMs: new Date(review.createdAt).getTime(),
    onActivity: i.onActivity,
  })
  const answer = await sample(turns, {
    ...SAMPLE_OPTIONS,
    tools,
    signal,
    onText: ({ text }) => i.onText(text),
  })
  return answer.text
}
