import { addDays, format } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { t } from '@/i18n'
import { parse } from '@/lib/date'
import type { Priority, Project } from '@/data/types'

/** 从一段话里整理出的一项任务。 */
export interface CapturedTask {
  title: string
  /** null 为不加入项目。 */
  projectId: string | null
  /** YYYY-MM-DD，没有说到日期时为 ''。 */
  endDate: string
  /** 没有说到轻重时为 null，任务进待分配。 */
  priority: Priority | null
  notes: string
}

type ProjectInfo = Pick<Project, 'id' | 'title' | 'description'>

/** 提示词里项目用序号代替 id：短，模型不会抄错。 */
const refOf = (index: number) => `P${index + 1}`

/** 日期由表格给出，模型只需要查，不需要推算星期。 */
const CALENDAR_DAYS = 21

export function buildCaptureInput(text: string, projects: ProjectInfo[], now: Date): string {
  const day = (i: number) => format(addDays(now, i), 'yyyy-MM-dd EEE', { locale: zhCN })
  const calendar = Array.from({ length: CALENDAR_DAYS }, (_, i) =>
    i === 0 ? `${day(i)}（今天）` : day(i),
  )
  const list = projects.map((p, i) => {
    const about = p.description.trim().replace(/\s+/g, ' ').slice(0, 80)
    return `${refOf(i)} ${p.title || '未命名项目'}${about ? `（${about}）` : ''}`
  })
  return `下面是用户对着麦克风随口说的一段话，由语音识别转成文字。请从里面找出用户要做或要等的事，整理成任务清单，这些任务会直接加进用户的任务列表。

<项目>
${list.join('\n') || '（没有项目）'}
</项目>

<日期>
${calendar.join('\n')}
</日期>

<用户说的话>
${text}
</用户说的话>

整理方法：
1. 一件事一项。停顿词、自言自语、「等一下」这类口头语不是任务。用户中途改口的，以后面说的为准。
2. title 用简短的中文写清要做什么，保留人名、事项等具体信息。等待某个日期或某个人的事，以「等」开头，例如「等审稿结果」。项目已经写在 project 里，title 不重复项目名，也不写识别错的项目名。没有说清在等什么时，写「等到 1 月 15 日」这样的日期，不要补充内容。
3. 语音识别常把英文缩写和专有名词写成读音相近的字，例如「西爱」是 CHI，「诶爱」是 AI。对照项目名和上下文改正，拿不准的保留原文。
4. project 填这件事所属项目的编号。用户说到了项目名、简称，或者内容明显属于某个项目时才填；与项目无关的生活琐事，或不能确定属于哪个项目的，填 null。
5. due 填截止或等到的日期，格式 YYYY-MM-DD，对照日期表换算。「下周三」是下一个自然周（周一开始）的周三；只说几号时，取今天或之后最近的那一天。没有说到日期填 null，不要猜。
6. priority：用户说很急、最重要时填 "high"，说不急时填 "low"，没有说填 null。
7. notes 只写用户说到、title 放不下的具体信息，没有填 ""。

只输出一个 JSON 数组，没有任务时输出 []。每一项的格式：
{"title": "…", "project": "P1" 或 null, "due": "YYYY-MM-DD" 或 null, "priority": "high"、"low" 或 null, "notes": ""}`
}

/** 校验模型返回的清单。有一项不符合格式就报错，不猜测、不丢弃，由用户重试。 */
export function parseCaptured(raw: unknown, projects: ProjectInfo[]): CapturedTask[] {
  const bad = (field: string) => {
    console.error(`[research-tracker] 语音整理的结果格式不对：${field}`, raw)
    return new Error(t('capture.badResult'))
  }
  if (!Array.isArray(raw)) throw bad('list')
  return raw.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw bad('item')
    const { title, project, due, priority, notes } = item as Record<string, unknown>
    if (typeof title !== 'string' || !title.trim()) throw bad('title')
    const owner = projects.find((_, i) => refOf(i) === project)
    if (project !== null && !owner) throw bad('project')
    if (due !== null && !isIsoDate(due)) throw bad('due')
    if (priority !== null && priority !== 'high' && priority !== 'normal' && priority !== 'low')
      throw bad('priority')
    return {
      title: title.trim(),
      projectId: owner?.id ?? null,
      endDate: due ?? '',
      priority,
      notes: typeof notes === 'string' ? notes.trim() : '',
    }
  })
}

function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && parse(v) !== null
}
