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
2027年1月1日，回答「现在进行 UI 的升级，重构吧……重点优化数据的传输方式、用户体验（ux），界面设计（ui）」（`docs/tasks/2026-12-31_界面系统重构.md`）。第 2 节的分层由五层改为七层：`shared` 拆成 `ui`、`i18n`、`lib`，表格与依赖关系重写。第 3 节补上 `home`、`undo` 两行，`tasks`、`notes`、`focus`、`calendar`、`settings` 五行按新文件改写。第 4 节第 2 条改为分区、对话框、笔记栏都在 `useUi`，新建任务的弹窗也在其中；第 4 条补上字段清单与写入时机；第 5 条改为撤销记录由 `features/undo` 生成文字；第 6 条运行状态改为由 `createRunner` 控制；新增第 8 至 10 条（时钟、异步流程、按需载入）。新增第 5 节「界面系统」，原第 5、6 节顺延；规范第 2、6 条改为新目录与双语。
同日，回答「保持目前上线的这个版本啊……正好你不是放了一些呃组件动效，然后字颜色间距和一些 skills 嘛……你用这些把当前目前的状态，目前的状态去优化提升」。第 2 节表格 ui 一行补上「动效与拖动」，lib 一行去掉「拖动排序」。第 5 节新增第 8 条，写明列表让位、展开收起、拖动各用哪个组件，以及哪些操作不播放动画。规范第 6 条「弹层进入 200ms 离开 120ms 且只改透明度与缩放」改为「动效按第 5 节第 8 条」。
同日，回答「图标 可以换x上他们推荐的icon 然后不要有颜色。然后直接发布吧」：第 5 节第 1 条后面补上图标的来源与做法，第 8 条的首屏代码大小由 126KB 改为 128KB。

## 1. 产品约束

1. 单人使用，数据只在本机：网页版存在浏览器 localStorage，桌面版（安装为应用的 claude.ai Artifact）存在 `~/Documents/Research Tracker/research-tracker.json`。
2. 两种运行环境共用一套代码。桌面版多出：本机文件、全局快捷键、菜单栏、置顶小窗、内置 Claude（sample）、读取工作区、语音添加任务。
3. 唯一的服务端是苹果日历订阅：`api/calendar/[id].ts`（Vercel Function），实现在 `src/server`。
4. 桌面版启动的子进程（`desktop.childProcess`）经过 Claude 桌面应用的 `disclaimer` 启动，不继承应用的 macOS 隐私权限。工作区在「文稿」里：find、grep 列不出、读不到那里的路径，textutil、unzip 读不了那里的文件，stat 可以取元数据；git 能读，原因未查明，读不到时错误写进评估的汇总问题。`desktop.fs` 在应用主进程里执行，有权限。所以读工作区的目录与文件内容用 `desktop.fs`；textutil、unzip、pdftotext 等外部程序只处理复制到临时目录的副本（`platform/workspace.ts` 的 `withTempCopy`）。

## 2. 分层

从上到下七层。上层可以依赖下层，下层不能依赖上层。

| 层 | 目录 | 内容 | 可以依赖 |
|---|---|---|---|
| app | `src/app`、`src/main.tsx` | 组合根：启动流程（网页与桌面）、外壳与导航、分区与对话框的载入、全局快捷键、桌面版启动页 | 全部 |
| features | `src/features/<功能>` | 一个功能的界面与逻辑 | features 及以下 |
| platform | `src/platform` | 运行环境适配：Artifact 能力、desktop 接口、sample、设置、托盘、快捷键、Claude 会话与深链接、提醒、工作区读取与子进程、录音与本机语音识别 | data、ui、i18n、lib |
| data | `src/data` | 领域模型：类型、Schema 与迁移、store、持久化、界面状态、时钟、日历订阅的数据格式 | i18n、lib |
| ui | `src/ui` | 组件库的唯一出口，基于 UI SDK（`@ui-sdk/react`）；设计变量与组件样式；动效与拖动 | i18n、lib |
| i18n | `src/i18n` | 中英字典，按语言格式化日期、时长与数量 | lib |
| lib | `src/lib` | 与业务无关的函数：日期、本机偏好、异步运行控制、窗口宽度 | 无 |
| server | `src/server` | 日历订阅接口 | data |

功能之间可以互相导入，但不能形成导入环。

## 3. 功能目录

| 目录 | 内容 |
|---|---|
| `features/home` | 首页：任务分组、筛选、拖动改组 |
| `features/tasks` | 任务行与任务列表、新建与编辑任务、分组与筛选的计算、勾选与删除等操作、任务菜单 |
| `features/capture` | 语音添加任务：录音弹窗、整理用的提示词与解析、添加后的结果 |
| `features/projects` | 项目列表、项目行、项目详情、项目目录选择 |
| `features/notes` | 笔记页、右侧笔记栏、置顶小窗、大纲编辑、关联选择、发送记录、转为提示词 |
| `features/calendar` | 日历页（宽窗口为月视图，窄窗口为小月历加当天列表）、苹果日历订阅与同步 |
| `features/focus` | 计时控件、回顾页、补记专注、专注统计 |
| `features/phd` | 博士申请：导师评估（汇总工作区材料、提示词、只读工具、运行状态、评估与对话的界面）、申请目标、本周汇总 |
| `features/prompts` | 生成提示词：写法、内置 Claude 的调用、任务上的入口 |
| `features/settings` | 语言、数据的导出导入与清空、桌面版设置 |
| `features/undo` | 撤销：按撤销记录生成文字与按钮 |

## 4. 数据流

1. 领域数据只有一个来源：`src/data/store` 的 `useStore`，按领域分片（`projectsSlice`、`sessionsSlice`、`notesSlice`、`reviewsSlice`、`historySlice`），类型集中在 `store/types.ts`。组件用选择器订阅需要的部分，调用 store 的操作修改数据。任务 id 全局唯一，任务的操作只用 id（`updateTodo(todoId, patch)`、`removeTodo`、`moveTodo`、`toggleTodoDone`），按 id 找任务和所在项目用 `src/data/selectors.ts` 的 `findTodo`。任务在所属项目的 `todos` 里，未加入项目的在 `inbox` 里（没有阶段，`stage` 为空字符串）；读取全部任务时两处都要读，用 `visibleTodos`。`addTodo`、`moveTodo` 的项目 id 传 `null` 表示不加入项目。
2. 界面状态（当前分区、对话框、右侧笔记栏、记笔记的焦点请求）在 `src/data/ui.ts` 的 `useUi`，不持久化（笔记栏是否固定存为本机偏好）。同一时间只有一个对话框，用 `open({ kind, … })` 打开，内容由 `src/app/Dialogs.tsx` 按 `kind` 载入；`stacked` 时关闭后回到前一个。组件直接调用 `goTo`、`open`、`openProject`、`openTodo`，不把回调一层层传下去。
3. 派生数据（看板分组、本周汇总、专注统计）由功能目录里的纯函数计算，组件里用 `useMemo` 缓存。
4. 持久化格式是 `{ state, version }`。store 不判断运行环境，存储后端由启动流程注入：网页版 `src/app/webBoot.ts` 设置防抖写入的 localStorage 并在渲染前水合；桌面版入口先接上数据文件存储，`src/app/boot.ts` 打开文件后水合，水合完成前的写入由文件后端丢弃。全部数据字段的清单只有一份，在 `src/data/state.ts`（`emptyData`、`pickData`），替换、清空、撤销、导出、持久化都用它。两种后端都合并 400 毫秒内的改动，窗口隐藏或关闭时立即写出；没有实际变化的修改不产生新状态，也不写入。文件先写临时文件再改名，每天第一次写入前备份。读写状态（正常、读不出、版本更新、写入失败）由 `src/data/persist.ts` 统一报告。
5. 领域操作只改状态。撤销记录只存类型与数据，提示文字和撤销按钮由 `features/undo` 按当前语言生成。
6. 博士申请的导师评估要几分钟。运行状态（阶段、最近的读取、错误、回复的流式文字、中止控制器）放在 `features/phd/useMentorRun.ts` 的模块级 store，流程在 `mentorRun.ts`，切换分区不中止，只有「停止」中止；完成后由它调用 `addReview` 保存，回复先 `appendReviewTurn` 写入用户这一条再调用 Claude。读工作区文件、运行 git、find、grep 等命令只在 `src/platform`（`workspace.ts`、`run.ts`、`codeTranscripts.ts`），读工作区的目录与内容用 desktop.fs（见产品约束第 4 条），提示词与解析是 `features/phd` 里的纯函数。申请目标存在本机设置 `settings.json`，不进数据文件。
7. 语音添加任务（`features/capture/useVoiceCapture.ts`）：`platform/recorder.ts` 录音并转成 16 kHz 单声道 WAV；`platform/transcribe.ts` 用 macOS 26 起自带的 SpeechTranscriber 在本机转成文字，识别程序的 Swift 源码在 `speechTool.ts`，第一次使用时用 `swiftc` 编译到 `~/Library/Caches/research-tracker`（需要 Xcode 命令行工具），录音写在临时目录，识别后删除；文字交给小模型（`modelTier: 'quick'`）整理成任务清单，校验后直接写入 store。任何一步出错都停在文字上，由用户修改、重试或接着说。发布桌面版时 Artifact 要声明 `microphone` 能力。
8. 时间只有一个来源：`src/data/clock.ts`。组件用 `useToday` 取今天的日期，午夜和回到窗口时更新；用 `useNow` 取倒计时的当前时间，按整秒更新，没有计时时不运行。
9. 会被重复触发或中途停止的异步流程（录音与整理、生成提示词、导师评估）都用 `src/lib/run.ts` 的 `createRunner`：同一时间只有最新一次可以写回结果，开始新的一次或停止时中止上一次。日历同步是串行队列，前一次请求结束后才发下一次。
10. 按需载入：首屏只有外壳与首页。其他分区、对话框、弹层组件在 `src/app/loaders.ts` 登记，浏览器空闲时依次取回。载入失败或渲染出错时由 `src/app/CrashGuard.tsx` 显示原因与刷新按钮。

## 5. 界面系统

1. 页面只从 `@/ui` 引入组件，不直接引用 `@ui-sdk/react`。缺组件时在 `src/ui` 新增。图标在 `src/ui/icons.tsx`，取自 Phosphor Icons，只收录用到的图标与粗细；没有用官方的 React 包，因为它的每个图标都带六种粗细。
2. 设计变量在 `src/ui/tokens.css`。组件样式在 `src/ui/*.css`，功能专用的样式在功能目录里的同名 `.css`，都写在 `components` 层，页面上的 Tailwind 工具类优先。
3. 窗口宽度分三档（`src/lib/viewport.ts`）：compact 小于 768，底部浮动导航；medium 768 到 1099，左侧图标栏；expanded 1100 起，可以固定右侧笔记栏。页面内部按容器宽度（`@container page`）变化，因为笔记栏会占用宽度。
4. 触屏与指针用 `pointer`、`hover` 媒体查询区分：触屏上控件高 44px，对话框、菜单、选择器变为底部面板，行内不放按钮，操作在详情里。
5. 菜单、月历、确认、通知、悬停提示在全局各只有一份，用函数打开（`openMenu`、`pickDate`、`confirm`、`toast`），列表里的每一行不挂自己的弹层。
6. 放不下的内容按优先级省略：任务行先去掉备注，再把项目名移到标题下方，日期始终保留；标题最多两行，其余一行加省略号，指针停在被截断的文字上时显示全文。每一节可以折叠，折叠状态存在本机。
7. 界面文字全部在 `src/i18n/zh.json` 与 `en.json`，两份的键一致，用 `t('组.键')` 取。切换语言时整个界面重新挂载，所以模块顶层不保存翻译后的文字。发给 Claude 的提示词与只读工具的结果固定用中文，不进字典。
8. 动效说明变化从哪里来、到哪里去，时长与曲线是 `tokens.css` 的变量。
   - 列表增删、换位：把列表放进 `Flip`，每一项写 `data-flip="标识"`，其余各项用弹簧滑到新位置，新出现的淡入。换筛选、换月份这类内容整体更换的变化写进 `still`，不播放。
   - 展开收起：`Section` 与 `Collapse`，高度随内容过渡，中途可以反向。
   - 拖动：`useReorder`（列表内排序）与 `useDropZones`（拖到另一个分组、另一天），基于指针事件，被拖的一项跟着指针，松手后由 `Flip` 归位，Esc 取消。没有采用拖放库：dnd kit 压缩后 40KB，motion 的布局动画 65KB，首屏的全部代码是 128KB。
   - 切换分区、搜索与筛选每天使用很多次，不播放动画。系统设为减少动态效果时只保留透明度与颜色的过渡。

## 6. 规范

1. 格式：Prettier（无分号、单引号、行宽 100）。`npm run format` 写入。
2. 文件名：组件 `PascalCase.tsx`；hook `useXxx.ts`；逻辑与测试 `camelCase.ts`、`camelCase.test.ts`；`src/ui` 用小写连字符，一个文件可以放一组相关的组件。同一目录里不要有只差大小写的两个文件。
3. 导入：跨目录用 `@/`，同目录用 `./`，不带扩展名。`src/server` 与它在运行时导入的 `src/data/calendarSnapshot.ts`、`src/data/ics.ts` 用相对路径，运行时导入带 `.js`（Vercel 函数不解析别名）。
4. 测试与被测文件放在同一目录，测试只导入本层及以下的模块。
5. 出错要暴露，不写静默降级。允许失败的地方（读界面偏好等）在注释里写明原因。
6. 注释用中文，界面文字中英双语。Radix 颜色、0.5px 边框、字号只有 13px、15px、28px 三种、动效按第 5 节第 8 条、不用「·」作分隔符、不加冗余说明文字。

## 7. 验证

| 命令 | 内容 |
|---|---|
| `npm run check` | 提交前运行：格式检查、lint、两种构建（含类型检查与样式编译）、测试 |
| `npm run lint` | ESLint 与架构检查（`scripts/check-architecture.mjs`：分层方向、导入环、导入写法、文件命名） |
| `npx tsc -b` | 类型检查，测试文件经 `tsconfig.test.json` 一起检查 |
| `npm test` | 单元测试（`src/**/*.test.ts`） |
| `npm run build`、`npm run build:artifact` | 网页版与桌面版构建 |
