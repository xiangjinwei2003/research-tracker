/** 阶段 ID，只在单个项目的 `stages` 数组内有效。 */
export type Stage = string

export interface StageDef {
  id: string
  name: string
  shortLabel: string
  /** 具体的 CSS 颜色（hex、rgb、oklch、颜色名）。导入时拒绝 `url()`。 */
  color: string
}

/** 默认的 9 个阶段的 HCI / CSCW 流程。新项目以此开始。 */
export function defaultStages(): StageDef[] {
  return [
    { id: 'literature', name: '文献调研', shortLabel: '文献', color: 'oklch(0.78 0.10 250)' },
    { id: 'design', name: '研究设计', shortLabel: '设计', color: 'oklch(0.78 0.10 200)' },
    { id: 'irb', name: 'IRB 审批', shortLabel: 'IRB', color: 'oklch(0.80 0.10 100)' },
    { id: 'data', name: '数据采集', shortLabel: '数据', color: 'oklch(0.78 0.10 150)' },
    { id: 'analysis', name: '数据分析', shortLabel: '分析', color: 'oklch(0.78 0.10 50)' },
    { id: 'writing', name: '论文写作', shortLabel: '写作', color: 'oklch(0.78 0.10 320)' },
    { id: 'submitted', name: '投稿/审稿', shortLabel: '投稿', color: 'oklch(0.78 0.10 0)' },
    { id: 'rebuttal', name: 'Rebuttal', shortLabel: 'Rebuttal', color: 'oklch(0.78 0.10 30)' },
    { id: 'done', name: '完成/搁置', shortLabel: '完成', color: 'oklch(0.70 0.05 250)' },
  ]
}

export type CollaboratorRole = 'advisor' | 'coauthor' | 'student' | 'other'

export interface Collaborator {
  id: string
  name: string
  role: CollaboratorRole
  /** 正在等待对方提供的内容。空字符串表示没有在等对方。 */
  waitingFor: string
}

/** 任务的重要程度（优先级）。任务上没有该字段时视为 'normal'。 */
export type Priority = 'high' | 'normal' | 'low'

/** 按重要程度从高到低排列，也是优先级切换按钮的循环顺序。 */
export const PRIORITY_ORDER: Priority[] = ['high', 'normal', 'low']

export interface PriorityMeta {
  /** 完整名称，例如周视图的分组标题。 */
  label: string
  /** 用于标签的简短名称。 */
  short: string
  /** 数值越小越重要，用于排序。 */
  rank: number
  /** 用于数量和标签的强调文字颜色（仅深色主题）。 */
  text: string
  /** 圆点指示器的背景色（仅深色主题）。 */
  dot: string
}

export const PRIORITY_META: Record<Priority, PriorityMeta> = {
  high: {
    label: '高优先级',
    short: '高',
    rank: 0,
    text: 'text-priority-high',
    dot: 'bg-priority-high',
  },
  normal: {
    label: '普通优先级',
    short: '普通',
    rank: 1,
    text: 'text-priority-normal',
    dot: 'bg-priority-normal',
  },
  low: {
    label: '低优先级',
    short: '低',
    rank: 2,
    text: 'text-priority-low',
    dot: 'bg-priority-low',
  },
}

/** 任务的优先级。没有该字段的旧任务，以及导入或手工编辑的 JSON 中超出联合类型的值，都解析为 'normal'，这样排序和渲染中的 `PRIORITY_META[...]` 查找不会出错。 */
export function todoPriority(t: { priority?: Priority }): Priority {
  return t.priority && t.priority in PRIORITY_META ? t.priority : 'normal'
}

export interface Todo {
  id: string
  title: string
  /** 截止日期，ISO 格式 YYYY-MM-DD。 */
  endDate: string
  done: boolean
  /** 阶段 ID，引用项目 `stages` 中的某个阶段。 */
  stage: Stage
  /** Importance / priority (drives the 本周 view ordering); absent = 'normal'. */
  priority?: Priority
  /**
   * 待分配：新建后还没定优先级。首页把它放在单独的「待分配」组，直到用户
   * 指定优先级（updateTodo 里设置 priority 会清掉此标记）。Absent = 已分配。
   */
  pending?: boolean
  notes?: string
  /** 勾掉的时刻（ISO）。取消勾选时清除；Schema 8 之前完成的任务没有这个字段。 */
  doneAt?: string
}

export interface Venue {
  /** 例如 CHI / CSCW / JMIR / 自定义 */
  name: string
  /** 投稿截止日期，ISO 日期字符串 YYYY-MM-DD */
  deadline: string
  /** 反驳（rebuttal）开始日期（可选） */
  rebuttalAt?: string
}

/** 项目标签，可多选。 */
export type ProjectTag = 'waiting' | 'active' | 'urgent' | 'casual'

/** 菜单与项目行里的显示顺序。 */
export const PROJECT_TAG_ORDER: ProjectTag[] = ['waiting', 'active', 'urgent', 'casual']

/** 标签的颜色类：Radix 暗色色阶 step 3 作底色、step 11 作文字色（令牌在 index.css）；「随意」用选中底色。 */
export const PROJECT_TAG_META: Record<ProjectTag, { label: string; tone: string }> = {
  waiting: { label: '等待', tone: 'bg-amber-3 text-amber-11' },
  active: { label: '推进', tone: 'bg-green-3 text-green-11' },
  urgent: { label: '急迫', tone: 'bg-red-3 text-red-11' },
  casual: { label: '随意', tone: 'bg-selected text-muted-foreground' },
}

export interface Project {
  id: string
  title: string
  description: string
  /** 标签，按 PROJECT_TAG_ORDER 排序且不重复。Absent = 无标签。 */
  tags?: ProjectTag[]
  /**
   * 项目身份色（单个 CSS 颜色字符串，如 oklch），任务行和项目列表里的圆点用它区分项目。
   * 归一化后一定非空（未设置时从 PROJECT_COLOR_PRESETS 自动分配）。
   */
  color: string
  /** 当前所在的主阶段，必须是 `stages` 中的某个 id。 */
  stage: Stage
  /** 该项目可用的阶段列表，有序。每个项目有各自的流程。 */
  stages: StageDef[]
  /** 项目开始日期，ISO 日期字符串，用作甘特图的左边界 */
  startDate: string
  venue?: Venue
  collaborators: Collaborator[]
  todos: Todo[]
  /** 自由格式的备注 */
  notes: string
  /** 不在主视图显示（保留作历史记录） */
  archived: boolean
  /** 本机项目目录的绝对路径，发送到 Claude Code 时作工作目录。Absent = 未设置。 */
  folder?: string
  createdAt: string
  updatedAt: string
}

/** 一次已记录的专注：一段完整或中途结束的倒计时。 */
export interface FocusSession {
  id: string
  /** 所选的倒计时时长，单位为分钟（30 或 60）。 */
  plannedMin: number
  /** 毫秒时间戳（Epoch）。 */
  startedAt: number
  endedAt: number
  /** 倒计时跑到 0 时为 true（否则为提前结束）。补记的记录为 true。 */
  completed: boolean
  /** 事后手动补记，没有经过倒计时。开始与结束时刻由用户填写的结束时间和时长得出，与计时器记录一样计入时段分布。Absent = 计时器记录。 */
  manual?: true
  /** 只有日期，没有真实的起止时刻：Schema 13 之前从当天 0 点开始写入的补记。只用于归到某一天，不计入时段分布。 */
  untimed?: true
  /** 不属于任何项目的自定义事项（如「英语」），只出现在专注记录里。有 projectId 时不使用。 */
  label?: string
  /** 备注。 */
  note?: string
  /** 与任务或项目的绑定；不存在表示自由专注。 */
  projectId?: string
  todoId?: string
  /** 非规范化的快照，使回顾在项目或任务被删除后仍然可用。 */
  projectTitle?: string
  todoTitle?: string
  /** 项目强调色的快照（原始 CSS 颜色）。 */
  color?: string
}

/** 正在运行的倒计时。持久化保存，重新加载后继续计时。 */
export interface ActiveTimer {
  startedAt: number
  plannedMin: number
  projectId?: string
  todoId?: string
  projectTitle?: string
  todoTitle?: string
  color?: string
}

/** 笔记发送到 Claude Code 的一次记录。 */
export interface NoteSent {
  /** 发送时刻，epoch ms。 */
  at: number
  /** 工作目录（绝对路径）。 */
  folder: string
  /** 实际发送的提示词。 */
  prompt: string
  /** 对应的 Claude Code 会话 id，找到后写入。 */
  sessionId?: string
}

/** 每日笔记的缩进上限：0 到 3 级。 */
export const NOTE_MAX_LEVEL = 3

/** 每日笔记的一条。同一天的条目按数组里的先后排列。 */
export interface NoteEntry {
  id: string
  /** 所属日期，本地日期 YYYY-MM-DD。 */
  date: string
  text: string
  /** 缩进层级，0 到 NOTE_MAX_LEVEL。 */
  level: number
  createdAt: string
  updatedAt: string
  /** 关联的项目。有 todoId 时一定有 projectId。 */
  projectId?: string
  todoId?: string
  /** 发送到 Claude Code 的记录，早的在前。 */
  sent?: NoteSent[]
}

/** 博士申请导师对整体进度的判断。 */
export type ReviewStatus = '符合进度' | '有风险' | '偏离'
/** 上次安排逐条核对的状态。 */
export type CheckStatus = '完成' | '部分完成' | '未做' | '看不到'

export const REVIEW_STATUSES: readonly ReviewStatus[] = ['符合进度', '有风险', '偏离']
export const CHECK_STATUSES: readonly CheckStatus[] = ['完成', '部分完成', '未做', '看不到']

/** 一次评估的结果，由内置的 Claude 返回的 JSON 校验而来。 */
export interface MentorResult {
  /** 旧版点评迁移来的记录为 null。 */
  status: ReviewStatus | null
  /** 开头一段：这周最犀利的洞察和建议，两三句。旧的评估里是总判断。 */
  verdict: string
  /** 最要紧的问题，按对目标的影响从大到小，最多 3 条。 */
  issues: { problem: string; impact: string; advice: string }[]
  /** 下周安排，最多 4 项；hours 不知道时为 null。 */
  next: { task: string; deliverable: string; hours: number | null }[]
  /** 逐条核对上次的下周安排，最多 6 项。 */
  checks: { item: string; status: CheckStatus; note: string }[]
  /** 这 7 天用户本人的能力有没有增长，按能力写，依据，哪些是 AI 做的。 */
  learning: string
  /** 距离目标：方面、现在、到目标日期需要达到的、这个月的下一步，最多 6 项。 */
  gaps: { area: string; now: string; needed: string; next: string }[]
  /** 要用户回答的问题，最多 3 个。 */
  questions: string[]
}

/** 评估下面的一条对话。 */
export interface MentorTurn {
  role: 'user' | 'mentor'
  text: string
  /** ISO 时间。 */
  at: string
}

/** 保存下来的一次评估，Schema 12 起取代旧的点评。 */
export interface MentorReview {
  id: string
  /** ISO，评估范围的结束。 */
  createdAt: string
  /** ISO，评估范围的开始。 */
  from: string
  /** 实际回答的模型 id；由档位回答时为 null。 */
  model: string | null
  /** 实际回答的档位。 */
  tier: string
  sources: {
    /** 申请计划目录名（只存最后一级名称）。 */
    planDir: string | null
    changedFiles?: number
    commits?: number
    sessions?: number
    /** Claude 读过的内容，按顺序，最多 REVIEW_READS_MAX 条。 */
    reads: string[]
    /**
     * 汇总材料时的问题（读不到的目录、取元数据失败、某个项目的提交读取失败），
     * 最多 REVIEW_PROBLEMS_MAX 条，每条最多 REVIEW_PROBLEM_CHARS 字。
     */
    problems: string[]
  }
  result: MentorResult
  thread: MentorTurn[]
}

/** 最多保存的评估条数（一年的周评估），新的在前。 */
export const REVIEW_KEEP = 52
/** 一条评估最多记下的读取条数。 */
export const REVIEW_READS_MAX = 60
/** 一条评估最多记下的汇总问题条数与每条的字数。 */
export const REVIEW_PROBLEMS_MAX = 20
export const REVIEW_PROBLEM_CHARS = 200

export interface AppState {
  projects: Project[]
  /** 已记录的专注，最新的在前。 */
  sessions: FocusSession[]
  /** 每日笔记，Schema 8 起。 */
  notes: NoteEntry[]
  /** 博士申请的评估，新的在前，Schema 12 起（取代 Schema 9 至 11 的 analyses）。 */
  reviews: MentorReview[]
  /** Schema 版本，用于以后的迁移 */
  version: number
}

/** 各项目的强调色，取 Radix 暗色色阶第 9 阶。排列顺序使相邻的颜色在色相环上相距较远：项目按位置自动分配颜色，因此前几个项目的颜色区分度最大（前五个至少相差 120°），避免出现难以区分的蓝到绿的连续色。 */
export const PROJECT_COLOR_PRESETS = [
  '#3e63dd', // indigo
  '#f76b15', // orange
  '#30a46c', // green
  '#ab4aba', // plum
  '#ffe629', // yellow
  '#0090ff', // blue
  '#e5484d', // red
  '#12a594', // teal
  '#8e4ec6', // purple
  '#ffc53d', // amber
  '#bdee63', // lime
  '#d6409f', // pink
] as const

/** 版本 6 至 10 的预设色（oklch），与 PROJECT_COLOR_PRESETS 同一下标是同一色相。只用于迁移。 */
export const OKLCH_PROJECT_COLOR_PRESETS: readonly string[] = [
  'oklch(0.72 0.15 264)',
  'oklch(0.71 0.16 40)',
  'oklch(0.74 0.14 162)',
  'oklch(0.69 0.16 328)',
  'oklch(0.80 0.13 96)',
  'oklch(0.72 0.13 230)',
  'oklch(0.68 0.17 18)',
  'oklch(0.74 0.12 196)',
  'oklch(0.68 0.15 300)',
  'oklch(0.77 0.15 66)',
  'oklch(0.78 0.14 132)',
  'oklch(0.70 0.16 350)',
]

/** 之前的（顺序排列的）预设顺序。仅用于识别按旧顺序自动分配了颜色的项目，使一次性迁移可以把这些项目重新分配为新的分散顺序，同时保留手工选择的颜色（不会匹配其中任何一项）。 */
export const LEGACY_PROJECT_COLOR_PRESETS: readonly string[] = [
  'oklch(0.72 0.15 264)',
  'oklch(0.72 0.13 230)',
  'oklch(0.74 0.12 196)',
  'oklch(0.74 0.14 162)',
  'oklch(0.78 0.14 132)',
  'oklch(0.80 0.13 96)',
  'oklch(0.77 0.15 66)',
  'oklch(0.71 0.16 40)',
  'oklch(0.68 0.17 18)',
  'oklch(0.70 0.16 350)',
  'oklch(0.69 0.16 328)',
  'oklch(0.68 0.15 300)',
]
