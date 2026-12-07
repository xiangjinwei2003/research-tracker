import { format } from 'date-fns'
import { REVIEW_STATUSES } from '@/data/types'
import type { MentorResult, MentorReview } from '@/data/types'
import type { Goal } from '@/platform/settings'

/**
 * 博士申请导师的提示词、模型参数、回复的解析与错误说明。纯函数。
 * 提示词原文见 docs/tasks/2026-12-07_博士申请导师重新设计.md 第 5 节，下文的节号都指这份文档。
 */

/** 用户要求 Opus 的最新模型；新的 Opus 发布后改这一个常量。 */
export const MENTOR_MODEL = 'claude-opus-5-5'

/** 整份输入按 UTF-8 计的上限（sample 的上限是 256 KiB，留出工具读取的余地）。 */
export const INPUT_MAX_BYTES = 200_000

const DAY_MS = 24 * 60 * 60 * 1000
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const md = (d: Date) => format(d, 'M月d日')
const ymd = (d: Date) => format(d, 'yyyy年M月d日')

function deadlineDate(deadline: string): Date {
  const [y, m] = deadline.split('-').map(Number)
  return new Date(y, m - 1, 1)
}

/** 到目标月份第一天还有几周，向下取整；已过时为负数或 0。 */
export function weeksUntil(deadline: string, now: Date): number {
  return Math.floor((deadlineDate(deadline).getTime() - now.getTime()) / (7 * DAY_MS))
}

/** 「还有 N 周」；目标月份第一天已过时为「已到目标日期」。 */
export function goalCountdown(deadline: string, now: Date): string {
  return deadlineDate(deadline).getTime() <= now.getTime()
    ? '已到目标日期'
    : `还有 ${weeksUntil(deadline, now)} 周`
}

/** 「2027年9月」。 */
export function deadlineText(deadline: string): string {
  return format(deadlineDate(deadline), 'yyyy年M月')
}

const ROLE =
  '你是用户的博士申请导师：资深研究者，熟悉博士录取和全额奖学金的评审，意见直接。你负责看清用户整体的进度：离目标还差多少，时间有没有花在缩小差距的事情上，方向有没有偏。计划和任务由用户自己定，具体项目由用户自己处理；你做判断、提建议，不布置任务。'

/** 两个提示词的【工具】一节末尾共用。 */
const TOOL_LIMITS =
  '搜索要限定在一个项目或目录里。工具都是只读的：你不能改文件，不要承诺改文件或在之后同步什么，也不要让用户去维护某个文件。读文件是为了弄清做了什么、到了哪个阶段；不根据文件或目录在不在判断进度。'

const WRITING =
  '用中文。判断带主体，写「我认为」「我判断」。数字写原始值。写用户看得懂的话：项目用项目名，不写文件路径和文件名，不引用 Claude Code 会话的原话和提交信息。不用比喻，不用口语，不用破折号和连字符连接句子，不写开场白和总结，不用「不是……而是……」的句式。'

function goalBlock(goal: Goal, now: Date): string {
  const countdown = goalCountdown(goal.deadline, now)
  const today = `今天是 ${ymd(now)}（${WEEKDAYS[now.getDay()]}）`
  return [
    goal.text,
    `目标日期：${deadlineText(goal.deadline)}。${today}，${
      countdown === '已到目标日期' ? '已到目标日期' : `距离目标日期${countdown}`
    }。`,
  ].join('\n')
}

const OUTPUT_FORMAT =
  '{"status": "符合进度、有风险或偏离", "verdict": "这周最犀利的洞察和建议，两三句", "issues": [{"problem": "现象", "impact": "对目标的影响", "advice": "一个建议：做什么，在什么时候之前"}], "learning": "这 7 天用户本人的能力有没有增长，按能力写，依据是什么，哪些是 AI 做的", "gaps": [{"area": "一作论文", "now": "现在的情况", "needed": "到目标日期需要达到的"}], "known": [{"text": "一条影响判断的事实", "source": "你说的，12月4日"}], "questions": ["要用户回答的问题，写明答案会改变哪项判断"]}'

const encoder = new TextEncoder()

function assertSize(bytes: number): void {
  if (bytes > INPUT_MAX_BYTES)
    throw new Error(
      `交给 Claude 的输入有 ${bytes} 字节，超过 ${INPUT_MAX_BYTES} 字节的上限，索引各节的上限需要调小`,
    )
}

/** 评估的完整输入（第 5.1 节）。evidence 是 formatEvidence 生成的各节。超过 INPUT_MAX_BYTES 时报错。 */
export function buildReviewInput(i: {
  goal: Goal
  now: Date
  from: Date
  evidence: string
}): string {
  const text = [
    ROLE,
    '',
    '【目标】',
    goalBlock(i.goal, i.now),
    '',
    '【任务】',
    `评估用户 ${md(i.from)} 至 ${md(i.now)} 这 7 天的学习和进度，给出建设性、一针见血的意见，让用户在目标日期前达到目标。只看整体：离目标的差距，时间的分配，方向，各条线所处的阶段。先给出这周最犀利的洞察和建议。`,
    '',
    '判断的方法：',
    '1. 从目标倒推。先确定到目标日期必须具备的条件：用户本人独立做研究的能力和证明它的成果（一作同行评审论文、研究经历、研究计划），最近学位的成绩，英语成绩，推荐人和目标导师的联系。申请计划里写了学校、导师和具体条件的，以它为准。再按剩下的周数判断现在应该到哪一步，这 7 天有没有缩小差距。',
    '2. 用户的计划只有三个来源：Research Tracker 里用户建的任务和截止日期，用户在对话里说要做的事，申请计划里用户确认过、还没过期的安排。你提过的建议，用户在对话里没有说要做的，不算用户的计划：不核对，不追问，不按没做处理。',
    '3. 事实按来源排先后：用户在对话里说的，用户的记录（专注、任务、笔记），工作区的痕迹（提交、会话、文件），最后是你的推断。上次评估的已知情况由你整理，和用户后来说的话或新的记录冲突时按后者改。专注记录是用户记下的时间，没记的时间看不到；提交和会话只说明做了什么、AI 做了多少，不用来估计用户花的时间，评估里不写提交次数和会话条数。',
    '4. 看不到不等于没做。阅读、英语练习、上课、开会这类工作不留文件，看不到时不按没做处理，想知道就放进问题里问用户。',
    '5. 分清用户能推进的事和取决于别人或条件的事（等审稿结果、等合作者、等导师反馈、等现场安排、缺数据）。后一种只写在等什么，不催，不算落后；建议只针对用户能推进的事。用户说过做不了、不做或先不管的事，不再要求推进，除非情况变了。不知道一个项目是什么、为什么做时，先在问题里问，用户回答之前不对它下结论、不给建议。',
    '6. 区分用户本人的能力和 AI 做出的产出。录取和同等能力看的是用户本人能不能独立读文献、设计研究、分析数据、用英文写作和报告。按这几项能力写这 7 天有没有增长、依据是什么；AI 做完而用户没有掌握的不算增长。',
    '7. 具体项目由用户自己处理。不评论项目里的研究方法、分析、写作内容、系统功能、工具和合作分工，不给这类建议。提到某个项目时，只写它在整体里的位置：占了多少时间，对应哪项条件，阶段有没有推进。',
    '8. 发现偏离直接说：时间长期花在不进申请材料的事情上，方向偏离申请计划写明的研究方向，用户自己定的截止日期过了而事情没有推进。',
    '9. 每个问题只给一个建议，只涉及时间分配、优先顺序、方向取舍或阶段目标，写清做什么、在什么时候之前。不排日程，不指定读哪几篇论文、写哪一节、做哪个功能，不写字数。建议由用户决定是否采纳，下一次评估不核对。',
    '10. 不清楚的事放进问题里问用户，只问答案会改变判断的。',
    '',
    '【工具】',
    '可以列目录、读文件（包括 docx、pptx、xlsx、pdf 里的文字）、搜索文字、看 git 提交和改动、读 Claude Code 会话里用户输入的内容。调用工具时路径写相对工作区根目录的路径。轮数有限，最后一轮必须给出结果：每一轮把要读的内容一次列全，同时调用多个工具。调用工具前后不写说明文字。',
    TOOL_LIMITS,
    '',
    '【写法】',
    WRITING,
    '',
    '【材料】',
    i.evidence,
    '',
    '【输出】',
    '读完需要的内容后，最后一条回复只有一个 JSON 对象，不要其他文字。格式：',
    OUTPUT_FORMAT,
    '要求：status 只用 符合进度、有风险、偏离。verdict 放这周最犀利的洞察和建议：洞察是这 7 天里对目标影响最大、用户自己最不容易看到的一点，带上最关键的一条依据；建议是针对它的一个做法，写清做什么、在什么时候之前。不写概括全周的总结，issues 不重复 verdict 说过的内容。issues 最多 3 条，按对目标的影响从大到小。gaps 最多 6 项，now 写清在推进、在等什么还是先不管。known 最多 8 条，写跨周有效、影响判断的事实：各条线的角色和阶段，在等什么，用户定下的取舍和约束（比如每周能用的时间、先不管的事、做不了的事和原因），用户说过的某个项目的用途；只写用户说过的、申请计划里写的和记录里看得到的，不写你的建议；source 写来源，用户在对话里说的写「你说的，M月d日」，申请计划里的写「申请计划，M月d日」，从记录看到的写「记录」；上次的 known 仍然成立的保留，用户纠正过的照用户说的改。questions 最多 3 个。每个字段一到三句。',
  ].join('\n')
  assertSize(encoder.encode(text).length)
  return text
}

/**
 * 回复评估时的一组对话（第 3.4 节、第 5.2 节）：第一条是身份、要求、目标、申请计划与这条评估的 JSON，
 * 之后按顺序放对话记录。最后一条必须是用户刚发的。planSection 是索引里「## 申请计划」一节。
 */
export function buildReplyTurns(i: {
  review: MentorReview
  goal: Goal
  planSection: string
  now: Date
}): Claude.sample.SampleMessage[] {
  const { review } = i
  const last = review.thread.at(-1)
  if (!last || last.role !== 'user') throw new Error('对话的最后一条应是用户的回复')
  const end = new Date(review.createdAt)
  const first = [
    ROLE,
    '',
    `下面是你在 ${md(end)} 写的评估，评估范围 ${md(new Date(review.from))} 至 ${md(end)}，以及评估依据的目标和申请计划。用户在回复你。`,
    '',
    '回答的要求：直接回应用户最新的一条。用户说的事实以用户为准，说明这会改变哪条判断；下一次评估会把它写进已知情况。用户说某件事做不了、不做或先不管时，接受这个前提，可以说明它对目标的影响，不再要求推进。不主动排日程或列任务；用户问怎么安排时再给建议。需要核实时用工具读文件。具体项目由用户自己处理，不主动评论或建议项目里的做法；用户问到时再回答。只写回答本身：纯文本，可以分段和编号，不用 Markdown 的标题、表格和加粗。',
    '',
    '【工具】',
    '可以列目录、读文件、搜索文字、看 git 提交和改动、读 Claude Code 会话里用户输入的内容。调用工具时路径写相对工作区根目录的路径。',
    TOOL_LIMITS,
    '',
    '【写法】',
    WRITING,
    '',
    '【目标】',
    goalBlock(i.goal, i.now),
    '',
    i.planSection,
    '',
    '【评估】',
    JSON.stringify(review.result),
  ].join('\n')
  const turns: Claude.sample.SampleMessage[] = [
    { role: 'user', content: first },
    ...review.thread.map((t) => ({
      role: t.role === 'user' ? ('user' as const) : ('assistant' as const),
      content: t.text,
    })),
  ]
  assertSize(turns.reduce((n, t) => n + encoder.encode(t.content as string).length, 0))
  return turns
}

/**
 * 带工具时回复含各轮的文字，取最后一个 JSON 对象：取最后一个 `}`，
 * 从前往后找第一个能与它组成合法 JSON 的 `{`。取不出时报错。
 */
export function extractLastJson(text: string): unknown {
  const end = text.lastIndexOf('}')
  if (end !== -1) {
    for (let i = text.indexOf('{'); i !== -1 && i < end; i = text.indexOf('{', i + 1)) {
      try {
        return JSON.parse(text.slice(i, end + 1))
      } catch {
        // 这个 { 与最后的 } 组不成 JSON，换下一个
      }
    }
  }
  throw new Error('Claude 的回复里没有可以读取的 JSON')
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

function rows<K extends string>(v: unknown, keys: K[], max: number): Record<K, string>[] {
  return (Array.isArray(v) ? v : [])
    .map((row) => {
      const x = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
      return Object.fromEntries(keys.map((k) => [k, str(x[k])])) as Record<K, string>
    })
    .filter((row) => keys.every((k) => row[k]))
    .slice(0, max)
}

/**
 * 校验模型返回的评估（第 3.5 节）：verdict（开头的洞察和建议）为空或状态不是三种之一时报错；
 * 其余数组只保留字段齐全的条目并按上限截断；格式之外的字段不保留。
 */
export function parseMentorResult(raw: unknown): MentorResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Claude 返回的不是 JSON 对象')
  const r = raw as Record<string, unknown>
  const verdict = str(r.verdict)
  if (!verdict) throw new Error('Claude 返回的结果缺少开头的洞察和建议')
  const status = str(r.status)
  if (!(REVIEW_STATUSES as readonly string[]).includes(status))
    throw new Error(`Claude 返回的状态「${status}」不是符合进度、有风险、偏离之一`)
  return {
    status: status as MentorResult['status'],
    verdict,
    issues: rows(r.issues, ['problem', 'impact', 'advice'], 3),
    learning: str(r.learning),
    gaps: rows(r.gaps, ['area', 'now', 'needed'], 6),
    known: rows(r.known, ['text', 'source'], 8),
    questions: (Array.isArray(r.questions) ? r.questions : []).map(str).filter(Boolean).slice(0, 3),
  }
}

export const TOOLS_UNAVAILABLE = '当前的 Claude 应用不能让 Claude 读取文件，请更新 Claude 桌面应用'

/** sample 的错误码对应的说明。hide 表示隐藏导师功能；cancelled 返回 null，不提示。 */
export function mentorErrorMessage(
  code: string,
  reason?: string,
): { message: string; hide: boolean } | null {
  switch (code) {
    case 'cancelled':
      return null
    case 'not_granted':
      return { message: '没有允许本应用使用 Claude', hide: true }
    case 'sampling_disabled':
    case 'not_declared':
    case 'capability_disabled':
    case 'capability_removed':
      return { message: '当前账号在这里不能使用 Claude', hide: true }
    case 'tools_unavailable':
      return { message: TOOLS_UNAVAILABLE, hide: false }
    case 'rate_limited':
      return {
        message:
          reason === 'usage_limit'
            ? '已达到 Claude 套餐的用量上限，稍后再试'
            : '请求太频繁，稍后再试',
        hide: false,
      }
    case 'prompt_too_large':
      return { message: '材料或读取的内容超过了一次能读的上限', hide: false }
    case 'refused':
      return { message: 'Claude 拒绝了这次请求', hide: false }
    case 'empty_completion':
      return { message: 'Claude 没有返回内容', hide: false }
    case 'session_expired':
      return { message: 'Claude 的登录已过期，请在 Claude 桌面应用里重新登录', hide: false }
    default:
      return { message: '连接 Claude 失败，可以再试一次', hide: false }
  }
}
