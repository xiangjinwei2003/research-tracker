# 架构

## 改动记录

2026年11月29日，回答「对整个代码库进行系统性的架构降熵、规范化归一、模块解耦和复杂度治理……适合大量 Agent 并行开发……重点优化数据的传输方式、用户体验（ux），界面设计（ui）」。
新建本文件：分层、目录、数据流、规范、验证。过程记录见 `docs/tasks/2026-11-29_架构治理.md`。
同日，存储改为启动时注入后，数据流第 3 条改写为注入方式；验证节 `npm run check` 一行补上两种构建；界面状态 store 加入后，数据流新增第 2 条（界面状态），原第 2 至 4 条顺延为第 3 至 5 条；store 拆分后，数据流第 1 条补上分片与类型文件的位置；任务操作改为只用 id 后，第 1 条末尾补上这一约定与 `findTodo`；验证节新增 `npm run check` 一行，`npx tsc -b` 一行补上测试文件一起检查。
同日，任务详情改由外壳打开后：数据流第 2 条补上任务详情、`openTodo`，以及新建任务的弹窗由发起的页面管理。
2026年11月30日，回答「全部改」，12px 与 13px 合并后：规范第 6 条「字号不超过 4 种」改为「字号只有 13px、15px、28px 三种」。
2026年12月4日，回答「博士申请模块进行重构，让内置的ai（opus的最新模型）作为一名博士生导师……对我的这周学习和进度进行评估」（`docs/tasks/2026-12-04_博士申请导师.md`）。功能目录 `features/phd` 一行「博士申请：本周汇总、申请计划材料、点评」改为「博士申请：导师评估（汇总工作区材料、提示词、只读工具、运行状态、评估与对话的界面）、申请目标、本周汇总」；数据流第 1 条分片名 `analysesSlice` 改为 `reviewsSlice`；数据流新增第 6 条，写明导师评估的运行状态放在模块级 store、读工作区与运行命令只在 platform；产品约束第 2 条桌面版多出的能力补上「读取工作区」；分层表 platform 一行的内容补上「工作区读取与子进程」。
2026年12月7日，回答「跑完了，请核对」（第一次真实运行时工作区改动扫描为 0 个文件、搜索报权限错误）：产品约束新增第 4 条，写明 Artifact 的子进程不能列出和读取「文稿」等受保护目录，读工作区内容用 desktop.fs，外部程序只处理临时副本；数据流第 6 条「读工作区文件、运行 git、find、grep 等命令只在 `src/platform`」后补上「读工作区的目录与内容用 desktop.fs（见产品约束第 4 条）」。
2026年12月31日，回答「加一个能够说话的功能……内置一个那种小模型帮我整理，然后自动帮我去布置这个任务……允许未加入项目的事项添加进去」。产品约束第 2 条桌面版多出的能力补上「语音添加任务」；分层表 platform 一行的内容补上「录音与本机语音识别」；功能目录新增 `features/capture` 一行；数据流第 1 条补上未加入项目的任务 `inbox`，新增第 7 条，写明语音添加任务的流程。

## 1. 产品约束

1. 单人使用，数据只在本机：网页版存在浏览器 localStorage，桌面版（安装为应用的 claude.ai Artifact）存在 `~/Documents/Research Tracker/research-tracker.json`。
2. 两种运行环境共用一套代码。桌面版多出：本机文件、全局快捷键、菜单栏、置顶小窗、内置 Claude（sample）、读取工作区、语音添加任务。
3. 唯一的服务端是苹果日历订阅：`api/calendar/[id].ts`（Vercel Function），实现在 `src/server`。
4. 桌面版启动的子进程（`desktop.childProcess`）经过 Claude 桌面应用的 `disclaimer` 启动，不继承应用的 macOS 隐私权限。工作区在「文稿」里：find、grep 列不出、读不到那里的路径，textutil、unzip 读不了那里的文件，stat 可以取元数据；git 能读，原因未查明，读不到时错误写进评估的汇总问题。`desktop.fs` 在应用主进程里执行，有权限。所以读工作区的目录与文件内容用 `desktop.fs`；textutil、unzip、pdftotext 等外部程序只处理复制到临时目录的副本（`platform/workspace.ts` 的 `withTempCopy`）。

## 2. 分层

从上到下五层。上层可以依赖它下面的任何一层，下层不能依赖上层。

| 层 | 目录 | 内容 | 可以依赖 |
|---|---|---|---|
| app | `src/app`、`src/main.tsx` | 组合根：启动流程（网页与桌面）、外壳与导航、全局快捷键、桌面版启动页 | 全部 |
| features | `src/features/<功能>` | 一个功能的界面与逻辑 | features、platform、data、shared |
| platform | `src/platform` | 运行环境适配：Artifact 能力、desktop 接口、sample、设置、托盘、快捷键、Claude 会话与深链接、提醒、工作区读取与子进程、录音与本机语音识别 | platform、data、shared |
| data | `src/data` | 领域模型：类型、Schema 与迁移、store、持久化、日历订阅的数据格式 | data、shared |
| shared | `src/shared` | 与业务无关：`ui`（shadcn 原件）、`components`（通用组件）、`lib`（工具函数） | shared |
| server | `src/server` | 日历订阅接口 | data |

功能之间可以互相导入，但不能形成导入环。

## 3. 功能目录

| 目录 | 内容 |
|---|---|
| `features/tasks` | 首页任务列表、任务行、新建与编辑任务、看板的分组与筛选、勾选与专注等任务操作 |
| `features/capture` | 语音添加任务：录音弹窗、整理用的提示词与解析、添加后的结果 |
| `features/projects` | 项目列表、项目行、项目详情、项目目录选择 |
| `features/notes` | 笔记页、右侧笔记栏、置顶小窗、大纲编辑、关联选择、发送记录、提示词编辑框 |
| `features/calendar` | 日历页、截止日期月历、苹果日历订阅与同步 |
| `features/focus` | 专注计时、专注回顾、补记专注、专注统计 |
| `features/phd` | 博士申请：导师评估（汇总工作区材料、提示词、只读工具、运行状态、评估与对话的界面）、申请目标、本周汇总 |
| `features/prompts` | 生成提示词：写法、内置 Claude 的调用、任务上的入口 |
| `features/settings` | 桌面版设置 |

## 4. 数据流

1. 领域数据只有一个来源：`src/data/store` 的 `useStore`，按领域分片（`projectsSlice`、`sessionsSlice`、`notesSlice`、`reviewsSlice`、`historySlice`），类型集中在 `store/types.ts`。组件用选择器订阅需要的部分，调用 store 的操作修改数据。任务 id 全局唯一，任务的操作只用 id（`updateTodo(todoId, patch)`、`removeTodo`、`moveTodo`、`toggleTodoDone`），按 id 找任务和所在项目用 `src/data/selectors.ts` 的 `findTodo`。任务在所属项目的 `todos` 里，未加入项目的在 `inbox` 里（没有阶段，`stage` 为空字符串）；读取全部任务时两处都要读，用 `visibleTodos`。`addTodo`、`moveTodo` 的项目 id 传 `null` 表示不加入项目。
2. 界面状态（当前分区、打开的项目详情与任务详情、右侧笔记栏、记笔记的焦点请求）在 `src/data/ui.ts` 的 `useUi`，不持久化（笔记栏是否固定存为本机偏好）。组件直接调用 `goTo`、`openProject`、`openTodo`、`toggleNotesPinned`、`requestNoteFocus`，不把回调一层层传下去。新建任务的弹窗由发起的页面管理，因为默认项目、分组和建完后的筛选处理取决于那个页面。
3. 派生数据（看板分组、本周汇总、专注统计）由功能目录里的纯函数计算，组件里用 `useMemo` 缓存。
4. 持久化格式是 `{ state, version }`。store 不判断运行环境，存储后端由启动流程注入：网页版 `src/app/webBoot.ts` 设置防抖写入的 localStorage 并在渲染前水合；桌面版入口先接上数据文件存储，`src/app/boot.ts` 打开文件后水合，水合完成前的写入由文件后端丢弃。文件先写临时文件再改名，每天第一次写入前备份。读写状态（正常、读不出、版本更新、写入失败）由 `src/data/persist.ts` 统一报告。
5. 领域操作只改状态；提示和撤销按钮由功能层负责。
6. 博士申请的导师评估要几分钟。运行状态（阶段、最近的读取、错误、回复的流式文字、中止控制器）放在 `features/phd/useMentorRun.ts` 的模块级 store，切换分区不中止，只有「停止」中止；完成后由它调用 `addReview` 保存，回复先 `appendReviewTurn` 写入用户这一条再调用 Claude。读工作区文件、运行 git、find、grep 等命令只在 `src/platform`（`workspace.ts`、`run.ts`、`codeTranscripts.ts`），读工作区的目录与内容用 desktop.fs（见产品约束第 4 条），提示词与解析是 `features/phd` 里的纯函数。申请目标存在本机设置 `settings.json`，不进数据文件。
7. 语音添加任务（`features/capture/useVoiceCapture.ts`）：`platform/recorder.ts` 录音并转成 16 kHz 单声道 WAV；`platform/transcribe.ts` 用 macOS 26 起自带的 SpeechTranscriber 在本机转成文字，识别程序的 Swift 源码在 `speechTool.ts`，第一次使用时用 `swiftc` 编译到 `~/Library/Caches/research-tracker`（需要 Xcode 命令行工具），录音写在临时目录，识别后删除；文字交给小模型（`modelTier: 'quick'`）整理成任务清单，校验后直接写入 store。任何一步出错都停在文字上，由用户修改、重试或接着说。发布桌面版时 Artifact 要声明 `microphone` 能力。

## 5. 规范

1. 格式：Prettier（无分号、单引号、行宽 100）。`npm run format` 写入。
2. 文件名：组件 `PascalCase.tsx`；hook `useXxx.ts`；逻辑与测试 `camelCase.ts`、`camelCase.test.ts`；`shared/ui` 沿用 shadcn 的小写连字符。同一目录里不要有只差大小写的两个文件。
3. 导入：跨目录用 `@/`，同目录用 `./`，不带扩展名。`src/server` 与它在运行时导入的 `src/data/calendarSnapshot.ts`、`src/data/ics.ts` 用相对路径，运行时导入带 `.js`（Vercel 函数不解析别名）。
4. 测试与被测文件放在同一目录，测试只导入本层及以下的模块。
5. 出错要暴露，不写静默降级。允许失败的地方（读界面偏好等）在注释里写明原因。
6. 注释与界面文字用中文。界面规则见用户的全局说明「界面设计」一节：Radix 颜色、0.5px 边框、字号只有 13px、15px、28px 三种、动画 ease-out 250ms 左右、不用「·」作分隔符、不加冗余说明文字。

## 6. 验证

| 命令 | 内容 |
|---|---|
| `npm run check` | 提交前运行：格式检查、lint、两种构建（含类型检查与样式编译）、测试 |
| `npm run lint` | ESLint 与架构检查（`scripts/check-architecture.mjs`：分层方向、导入环、导入写法、文件命名） |
| `npx tsc -b` | 类型检查，测试文件经 `tsconfig.test.json` 一起检查 |
| `npm test` | 单元测试（`src/**/*.test.ts`） |
| `npm run build`、`npm run build:artifact` | 网页版与桌面版构建 |
