# AGENTS.md

给在这个仓库里工作的 Agent（以及人）的说明。结构与数据流的完整说明见 [ARCHITECTURE.md](ARCHITECTURE.md)，这里只写动手时需要的规则。

## 改动记录

2026年11月29日，回答「对整个代码库进行系统性的架构降熵、规范化归一、模块解耦和复杂度治理……适合大量 Agent 并行开发」。
新建本文件：开始之前、东西放在哪里、常见改动的做法、规范、验证、并行开发。
同日，`npm run check` 加上两种构建后：「开始之前」第 3 条改为只运行 `npm run check` 并看退出码；验证节三行合为一行。原因是一次样式编译错误（工具类循环引用）没有被原来的检查覆盖。
同日，节标题统一后：第 4 节第 7 条末尾补上页面标题、节标题、可折叠的一节各用哪个组件。
同日，悬停控件统一后：第 4 节第 7 条末尾补上 `reveal-scope` 与 `reveal` 的用法。
同日，任务详情改由外壳打开后：第 3 节第 2 条加上 `openTodo(todoId)`；第 3 条加上列表里勾选完成用 `useDelayedComplete`。
同日，提示统一后：第 4 节第 7 条末尾补上 `IconButton`、`Hint` 与原生 title 的分工。
同日，加入开关组件后：第 4 节第 7 条末尾补上设置项用 `Switch`。
同日，对话框加入底部区后：第 4 节第 7 条末尾补上对话框的底部按钮与初始焦点写法。
2026年11月30日，输入框统一后：第 4 节第 7 条末尾补上输入框与快速添加任务用哪个组件。
同日，回答「全部改」，12px 与 13px 合并后：第 4 节第 7 条「字号不超过 4 种，最小 12px」改为「字号只有三种」并写明对应的类名，架构检查会拦截其他字号。
同日，菜单项组件移到 shared 后：第 4 节第 7 条末尾补上同一组菜单项用 `MenuParts` 同时放进下拉菜单与右键菜单。
同日，架构检查加入颜色规则后：第 4 节第 7 条「颜色只用 Radix 色阶变量」后补上不加透明度、不写死十六进制，由架构检查拦截。
同日，组件文件按组件拆分后：第 4 节第 2 条补上组件文件要导出与文件同名的组件，由架构检查拦截。
2026年12月7日，回答「跑完了，请核对」（第一次真实运行时工作区改动扫描为 0 个文件、搜索报权限错误）：第 4 节新增第 10 条，不要用 find、grep 等子进程遍历或读取工作区，用 desktop.fs，外部程序只处理临时副本。

## 1. 开始之前

1. 读 ARCHITECTURE.md 的分层与数据流两节。
2. `npm install`，`npm run dev` 打开网页版。桌面版（claude.ai Artifact）用 `npm run build:artifact` 构建，产物是 `dist-artifact/research-tracker.html`。
3. 改完运行 `npm run check`（格式、lint 与架构检查、两种构建、单元测试），通过才提交。看命令的退出码，不要只在输出里找关键字。

## 2. 东西放在哪里

| 要做的事 | 位置 |
|---|---|
| 一个功能的界面和它专用的逻辑 | `src/features/<功能>/` |
| 领域类型、Schema 与迁移 | `src/data/types.ts`、`src/data/normalize.ts` |
| 修改领域数据的操作 | `src/data/store/` 里对应的分片，签名写在 `store/types.ts` |
| 按 id 查找、派生数据 | `src/data/selectors.ts`（多个功能共用）或功能目录里的纯函数（只有这个功能用） |
| 当前分区、项目详情、笔记栏等界面状态 | `src/data/ui.ts` |
| 调用桌面接口、sample、文件、子进程 | `src/platform/` |
| 与业务无关的组件和工具函数 | `src/shared/components`、`src/shared/lib`；shadcn 原件在 `src/shared/ui` |
| 启动流程、外壳、全局快捷键 | `src/app/` |

下层不能导入上层（app → features → platform → data → shared），功能之间不能形成导入环。`npm run lint` 会检查。

## 3. 常见改动

1. **新增一个分区**：在 `src/data/ui.ts` 的 `Tab` 加上 id；在 `src/app/tabs.ts` 的 `TAB_ORDER` 定顺序；在 `src/app/Header.tsx` 的 `TABS` 加名称、图标与颜色；在 `src/app/App.tsx` 的 `Page` 渲染页面组件。页面组件放在 `src/features/<功能>/`，标题用 `shared/components/PageHeader`。
2. **在任意位置打开项目详情、任务详情或切换分区**：调用 `useUi` 的 `openProject(id)`、`openTodo(todoId)`、`goTo(tab)`，不要把回调一层层传下去。
3. **修改任务**：只用任务 id，`useStore.getState().updateTodo(todoId, patch)`；完成、删除、开始专注用 `features/tasks/todoActions.ts`，它们带撤销提示；列表里的勾选完成用 `features/tasks/useDelayedComplete.ts`，先显示完成状态再移出。
4. **给数据加字段**：改 `src/data/types.ts`；`src/data/normalize.ts` 里按白名单读出新字段；需要迁移时把 `SCHEMA_VERSION` 加一并在 `normalize.test.ts`、`store/*.test.ts` 补上旧数据的测试。先拿升级前的真实数据测一遍迁移。
5. **调用内置的 Claude**：用 `platform/sample.ts` 的 `useSample()`；写提示词的指令只有一套，在 `features/prompts/promptDraft.ts`。

## 4. 规范

1. 格式交给 Prettier（`npm run format`），不手工调整。
2. 文件名：组件 `PascalCase.tsx`，文件里要导出与文件同名的组件（按组件名就能找到文件，架构检查会拦截），hook `useXxx.ts`，逻辑与测试 `camelCase.ts`、`camelCase.test.ts`，`shared/ui` 用小写连字符。同一目录里不能有只差大小写的两个文件（macOS 不区分大小写，Vercel 的构建区分）。
3. 导入：跨目录用 `@/`，同目录用 `./`，不带扩展名。例外是 `src/server` 及它在运行时导入的 `src/data/calendarSnapshot.ts`、`src/data/ics.ts`：相对路径，运行时导入带 `.js`。
4. 测试与被测文件放在一起，测试也参加类型检查。
5. 出错要暴露。不写吞掉错误、给默认值、静默降级的代码；允许失败的地方在注释里写明原因。
6. 注释、提交信息、界面文字用中文。提交信息的第一行用 `feat:`、`fix:`、`refactor:`、`style:`、`docs:`、`chore:` 开头。
7. 界面：颜色只用 `src/index.css` 里的 Radix 色阶变量，不加透明度（`/50` 这类写法）、不写死十六进制，架构检查会拦截；线条与边框 0.5px；字号只有三种：`text-sm`（13px）、`text-base`（15px）、`text-title`（28px），`npm run lint` 的架构检查会拦截其他字号；动画少用，需要时 ease-out 250ms 左右；不用「·」作分隔符；不加冗余的说明文字；圆角与阴影克制，嵌套的圆角同心。页面标题用 `shared/components/PageHeader`，节标题用 `SectionHeader`，可折叠的一节用 `CollapsibleSection`。只在悬停时出现的控件：所在的行加 `reveal-scope`，控件加 `reveal`。只有图标的按钮用 `shared/components/IconButton`（提示文字必填），其他需要提示的按钮用 `Hint`；原生 `title` 只用来显示被截断的文字与图表数据点的完整内容。立即生效的设置项用 `shared/ui/switch`，动作用按钮。对话框的按钮放在 `Dialog` 的 `footer`，初始焦点用 `data-autofocus` 声明，不用 `autoFocus`。输入框用 `shared/ui/input` 的 `Input`（工具栏里用 `variant="quiet"`）与 `Textarea`，快速添加任务用 `features/tasks/QuickAddTodo`。同一组菜单项要同时放进下拉菜单与右键菜单时，写成接收 `shared/ui/menu-parts` 的 `MenuParts` 的函数。
8. 文档：改任何 `.md` 都在同一份文档的「改动记录」里写日期、回应的是哪条要求、改了哪一句。
9. 仓库是公开的：提交里不写个人项目名、个人目录或本机路径。
10. 桌面版读本机文件：不要用 find、grep、textutil 等子进程遍历或读取工作区。Claude 桌面应用启动的子进程不继承应用的隐私权限，读不到「文稿」等受保护目录（只能用 stat 取元数据）。列目录、读内容用 `desktop.fs`；外部程序只处理复制到临时目录的副本（`platform/workspace.ts` 的 `withTempCopy`）。详见 ARCHITECTURE.md 产品约束第 4 条。

## 5. 验证

| 命令 | 内容 |
|---|---|
| `npm run check` | 格式检查、ESLint、架构检查、网页版与桌面版构建（含类型检查与样式编译）、单元测试 |

界面改动还要在开发服务器里实际看一遍：窄窗口（手机宽度）、侧栏只显示图标的宽度（768 到 1099px）、宽窗口各看一次，并检查控制台没有报错。开发服务器在文件搬动或删除后可能缓存旧的模块路径，出现 404 时重启它。

## 6. 并行开发

1. 一个 Agent 负责一个功能目录。只改自己目录里的文件时，与其他 Agent 不会冲突。
2. 共用的文件改动要小而集中：`src/data/types.ts`、`src/data/store/types.ts`、`src/data/ui.ts`、`src/app/*`、`src/shared/*`、`src/index.css`。改这些文件的提交里不要夹带别的改动。
3. 改动 Schema（`SCHEMA_VERSION`）同一时间只能有一个 Agent 在做。
4. 每次提交前从主分支拉取最新代码，运行 `npm run check`。
