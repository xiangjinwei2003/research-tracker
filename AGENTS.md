# AGENTS.md

给在这个仓库里工作的 Agent（以及人）的说明。结构与数据流的完整说明见 [ARCHITECTURE.md](ARCHITECTURE.md)，这里只写动手时需要的规则。

改动记录：`docs/AGENTS_改动记录.md`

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
| 当前分区、对话框、笔记栏等界面状态 | `src/data/ui.ts` |
| 今天的日期、倒计时的当前时间 | `src/data/clock.ts` 的 `useToday`、`useNow` |
| 调用桌面接口、sample、文件、子进程 | `src/platform/` |
| 组件与设计变量 | `src/ui` |
| 界面文字、日期与数量的格式 | `src/i18n` |
| 与业务无关的函数 | `src/lib` |
| 启动流程、外壳、全局快捷键 | `src/app/` |

下层不能导入上层（app → features → platform → data → ui → i18n → lib，其中 data 不使用 ui），功能之间不能形成导入环。`npm run lint` 会检查。

## 3. 常见改动

1. **新增一个分区**：在 `src/data/ui.ts` 的 `Tab` 加上 id；在 `src/app/tabs.ts` 的 `TAB_ORDER` 定顺序、`TAB_ICON` 加图标；名称写进字典的 `nav`；在 `src/app/loaders.ts` 的 `PAGE` 与 `src/app/Pages.tsx` 登记页面组件。页面组件放在 `src/features/<功能>/`，默认导出，最外层用 `Page`。
   **新增一个对话框**：在 `src/data/ui.ts` 的 `Dialog` 加一种 `kind`，在 `src/app/loaders.ts` 的 `DIALOG` 与 `src/app/Dialogs.tsx` 登记，用 `useUi.getState().open({ kind })` 打开。
2. **在任意位置打开项目详情、任务详情或切换分区**：调用 `data/ui.ts` 的 `openProject(id)`、`openTodo(todoId)`、`useUi.getState().goTo(tab)`，不要把回调一层层传下去。
3. **修改任务**：只用任务 id，`useStore.getState().updateTodo(todoId, patch)`；完成、删除用 `features/tasks/todoActions.ts`，它们带撤销提示；列表里的勾选用 `features/tasks/completing.ts` 的 `toggleTodo`，先显示完成状态再移出，切换分区不影响。
4. **给数据加字段**：改 `src/data/types.ts`；新增一类数据时在 `src/data/state.ts` 的清单里加一行；`src/data/normalize.ts` 里按白名单读出新字段；需要迁移时把 `SCHEMA_VERSION` 加一并在 `normalize.test.ts`、`store/*.test.ts` 补上旧数据的测试。先拿升级前的真实数据测一遍迁移。
5. **调用内置的 Claude**：用 `platform/sample.ts` 的 `useSample()`；写提示词的指令只有一套，在 `features/prompts/promptDraft.ts`。
6. **写一个能中途停止或重复触发的异步流程**：用 `src/lib/run.ts` 的 `createRunner`，每次写回结果前判断 `current()`，不自己维护序号或标志。

## 4. 规范

1. 格式交给 Prettier（`npm run format`），不手工调整。
2. 文件名：组件 `PascalCase.tsx`，文件里要导出与文件同名的组件（按组件名就能找到文件，架构检查会拦截），hook `useXxx.ts`，逻辑与测试 `camelCase.ts`、`camelCase.test.ts`，`src/ui` 用小写连字符。同一目录里不能有只差大小写的两个文件（macOS 不区分大小写，Vercel 的构建区分）。
3. 导入：跨目录用 `@/`，同目录用 `./`，不带扩展名。例外是 `src/server` 及它在运行时导入的 `src/data/calendarSnapshot.ts`、`src/data/ics.ts`：相对路径，运行时导入带 `.js`。
4. 测试与被测文件放在一起，测试也参加类型检查。
5. 出错要暴露。不写吞掉错误、给默认值、静默降级的代码；允许失败的地方在注释里写明原因。
6. 注释与提交信息用中文，界面文字中英双语。提交信息的第一行用 `feat:`、`fix:`、`refactor:`、`style:`、`docs:`、`chore:` 开头。
7. 界面：
   - 组件只从 `@/ui` 引入，不直接引用 `@ui-sdk/react`，不在页面里临时写一个。只有图标的按钮用 `IconButton`（`label` 必填，同时是提示），主操作用 `GlassButton`，页面用 `Page`，一节用 `Section`，设置项用 `Switch`，动作用按钮。
   - 图标只从 `@/ui/icons` 引入，取自 Phosphor Icons，不带颜色：默认灰色，当前或打开的一项用正文颜色。新增图标的做法写在 `src/ui/icons.tsx` 开头。
   - 菜单、日期、确认、通知用函数打开：`openMenu`、`openContextMenu`、`pickDate`、`confirm`、`toast`。菜单项写成返回 `MenuGroups` 的函数，更多按钮与右键菜单共用，例如 `features/tasks/todoMenu.ts`。
   - 颜色只用 `src/ui/tokens.css` 里的 Radix 色阶变量，不加透明度（`/50` 这类写法）、不写死十六进制；字号只有 `text-sm`（13px）、`text-base`（15px）、`text-title`（28px）。这两条由架构检查拦截。间距用 4 的倍数，嵌套的圆角同心，线条 0.5px。
   - 动效的时长与曲线只用 `src/ui/tokens.css` 的变量。列表会增删、换位时放进 `Flip`，每一项写 `data-flip`；展开收起用 `Section` 或 `Collapse`；拖动用 `useReorder` 或 `useDropZones`，不用原生的 `draggable`。切换分区、搜索与筛选不播放动画。写法见 ARCHITECTURE.md 第 5 节第 8 条。
   - 不用「·」作分隔符，不加说明文字。
   - 只在悬停时出现的控件：所在的行加 `reveal-scope`，控件加 `reveal`。触屏上不显示，同样的操作要在详情里有。点按范围不足 44px 的文字按钮加 `touch-target`。
   - 被截断的文字悬停时自动显示全文，不写 `title`；图表数据点的内容写在 `data-hint`。
   - 对话框的按钮放在 `Modal` 的 `footer`，初始焦点用 `data-autofocus` 声明，不用 `autoFocus`。
   - 界面文字写进 `src/i18n/zh.json` 与 `en.json`，用 `t('组.键')` 取，模块顶层不保存翻译后的文字。文案写之前先看图标、位置、标题是否已经说明。发给 Claude 的提示词用中文，不进字典。
8. 文档：改任何 `.md` 都在同一份文档的「改动记录」里写日期、回应的是哪条要求、改了哪一句。
9. 仓库是公开的：提交里不写个人项目名、个人目录或本机路径。
10. 桌面版读本机文件：不要用 find、grep、textutil 等子进程遍历或读取工作区。Claude 桌面应用启动的子进程不继承应用的隐私权限，读不到「文稿」等受保护目录（只能用 stat 取元数据）。列目录、读内容用 `desktop.fs`；外部程序只处理复制到临时目录的副本（`platform/workspace.ts` 的 `withTempCopy`）。详见 ARCHITECTURE.md 产品约束第 4 条。

## 5. 验证

| 命令 | 内容 |
|---|---|
| `npm run check` | 格式检查、ESLint、架构检查、网页版与桌面版构建（含类型检查与样式编译）、单元测试 |

界面改动还要在开发服务器里实际看一遍：窄窗口（手机宽度）、中等宽度（768 到 1099px）、宽窗口（1100px 起可以固定右侧笔记栏）各看一次，中文与英文各看一次，并检查控制台没有报错。开发服务器在文件搬动或删除后可能缓存旧的模块路径，出现 404 时重启它。

## 6. 并行开发

1. 一个 Agent 负责一个功能目录。只改自己目录里的文件时，与其他 Agent 不会冲突。
2. 共用的文件改动要小而集中：`src/data/types.ts`、`src/data/store/types.ts`、`src/data/ui.ts`、`src/app/*`、`src/ui/*`、`src/i18n/*`、`src/lib/*`。改这些文件的提交里不要夹带别的改动。
3. 改动 Schema（`SCHEMA_VERSION`）同一时间只能有一个 Agent 在做。
4. 每次提交前从主分支拉取最新代码，运行 `npm run check`。
