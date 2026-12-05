# dsh-lanes

![dsh-lanes 封面：鲸鱼女仆坐在书桌前，旁边是 DeepSeek Harness 的任务与上下文面板](https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/banner.png)

[![release](https://img.shields.io/github/v/tag/qiyuxi24/dsh-lanes?sort=semver)](https://github.com/qiyuxi24/dsh-lanes/tags) [![npm](https://img.shields.io/npm/v/dsh-lanes)](https://www.npmjs.com/package/dsh-lanes) [![license](https://img.shields.io/github/license/qiyuxi24/dsh-lanes)](LICENSE)

[English](README.md) | [中文](README_zh.md)

仓库：https://github.com/qiyuxi24/dsh-lanes

把 **todo 账本工作流**做成 DSH 宿主级插件：
**常驻提示段** + **原生工具** + **全局账本里的上下文留存**。

它脱胎于 [dsh-todo-ledger](https://github.com/haruri03/dsh-todo-ledger)，此后已经长成另一个产品：
账本是全局一份而不是每个仓库一份，面板换成「日历 / 周 / 时间线」加艾森豪威尔四象限，另有课表层，
紧急度与重要度改为派生而非手填。

它解决的是「靠 skill / AGENTS.md 提醒，模型容易忘、要在每轮重写清单」的问题：

| 旧做法 | 这个插件 |
|---|---|
| 规则写在 AGENTS.md / skill 里，模型不读就失效 | 宿主级 `systemPrompt.section`，每个会话每步都在，不依赖模型记得加载 |
| 用系统 `todo_write` 每轮覆盖式重写，进度丢失 | 权威状态落在全局 `_todo/` 文件里，跨会话、跨压缩都在 |
| 上下文只存在于对话历史，压缩后丢失 | `todo_checkpoint` / `todo_note` 把结论和下一步写进 `_todo/context/`，每次组装自动注入快照 |
| 模型要自己拼 shell 命令 | 18 个原生工具，schema 校验、错误可读 |

文件格式是纯 Markdown，外部工具可以直接读写同一份账本；插件自带的读取器只依赖它自己写入的文件。

账本脚手架跟随调用方的选择：`todo_init` 与 `todo_add` 接受可选的 `language`（`en` 或 `zh`），插件按所选形式写入该账本的文件。默认英文，因此非中文环境的用户始终得到英文账本。两种书写形式都能读取，无论账本由哪种语言写成（包括更早版本创建的账本）都继续可用；各章节内的内容不受限制。

## 先登记，再实施

已有账本时，提示词要求 agent 对用户请求的实质性新工作，先复用匹配任务；没有匹配项则先调用 `todo_add`，再编辑交付文件、更改配置或运行改变项目状态的命令。登记的是用户要求的结果，不是每个实施步骤。允许先做简短的只读范围检查；简单问答和只读检查无需建任务。范围不明确时先澄清，不编造任务。历史检查点和推测的后续工作不构成新工作的授权。没有账本时，仅在用户要求或确认后初始化。

这是提示词引导，不是运行时执行拦截，也不会自动推断并创建任务。

## 环境要求

DeepSeek Harness `0.1.0`–`0.2.x` 与 Node `>= 22`。没有别的：无依赖、无构建步骤、无安装脚本。

## 安装（手动）

任选其一：

**人类**：把本目录复制到 `$HOME/.dsh/profiles/<profile>/node_modules/dsh-lanes`，再在 profile 的 `cordis.patch.yml` 追加：

```yaml
- insert:
    - id: lanes
      name: './lib/index.js'
```

**Agent**：让 agent 运行 `plugin_manager install_bundle --target "<path-to-plugin>"`。

### 从 Git 自动安装

仓库根就是包（含 `package.json` 与 `dsh.bundle`）时，可以直接用 Git 地址安装：

```powershell
plugin_manager install_bundle --target "git+https://github.com/qiyuxi24/dsh-lanes.git"
```

等价的人类操作：Web 插件页「添加插件」粘贴同一地址，或命令行：

```powershell
dsh plugin --profile <profile> add "git+https://github.com/qiyuxi24/dsh-lanes.git"
```

### 从 npm 安装

包名为 `dsh-lanes`，发布到 npm 后直接写包名即可安装：

```powershell
plugin_manager install_bundle --target "dsh-lanes"
```

```powershell
dsh plugin --profile <profile> add dsh-lanes
```

也支持 tarball URL。更新时先卸载再安装，或等待新版本发布。

装好后新会话的系统提示里会多出一段 `[lanes · cross-session tasks and context (injected by dsh-lanes)]`（面向模型的文本一律英文）；工具列表里多出
`todo_context / todo_list / todo_add / todo_describe / todo_edit / todo_material / todo_schedule / todo_profile / todo_show / todo_status / todo_complete / todo_archive / todo_remove / todo_note / todo_checkpoint / todo_snapshot / todo_doctor / todo_init`。

宿主侧代码在启动时加载，所以安装或更新后要重启 DSH；侧栏面板是纯客户端 JavaScript，刷新页面即可出现。

## 目录与文件格式

在账本根（含 `_todo/` 的全局目录，默认 `$DSH_HOME/lanes`）下；已经用 `todo/` 的旧账本继续可用，两个名字只认其一：

```
_todo/
├── todo.md              队列：`- [status] slug`
├── tasks.md             目录：`- [status] **slug** — 标题 → [详情](tasks/slug.md)`
├── tasks/<slug>.md      详情：目标 / 子项 / 验收 / 进度 / 阻塞 / 相关文件
├── archived/<slug>.md   结案 + ## 交付记录（含签收原话）
├── schedule.md          课表/会议条目（todo_schedule）；不是任务，没有状态
├── profile.md            长期目标与权重（派生重要度的判据）、评分系数、行为开关
├── AGENTS.md            todo_init 生成的目录说明
├── materials/           按日期归集的资料引用
│   └── YYYY-MM-DD.md    todo_material 写入；不复制目标文件或对话正文
└── context/             ← 本插件新增
    ├── now.md           当前目标 / 下一步 / 关键文件（todo_checkpoint 覆盖写）
    └── log.md           追加式流水（工具操作自动留痕 + todo_note）
```

状态只有 `todo` / `doing` / `blocked` / `review`；没有 `done`。`review` = 做完等负责人签收。
结案必须带 `evidence` 与 `signoff`（负责人原话），缺一不可——这是 todo 账本工作流的硬规则。

## 工作机制

```mermaid
flowchart LR
  subgraph host["DSH 宿主"]
    prompt["系统提示装配"]
    tools["原生 todo_* 工具"]
    cli["lanes-context 命令行"]
  end
  subgraph plugin["dsh-lanes"]
    section["提示词段落 + 快照"]
    store["lib/store.js"]
    reader["lib/context-reader.js"]
    format["lib/format.js<br/>中英模板 + 别名表"]
  end
  subgraph repo["账本根"]
    files["_todo/<br/>todo.md · tasks.md · tasks/*.md<br/>archived/ · context/now.md · context/log.md"]
  end
  prompt --> section
  section -->|读| store
  tools --> store
  cli --> reader
  reader --> store
  store -->|读写| files
  store --> format
```

提示词段落是从账本**现算**出来的，不是存在账本里：每次装配提示词都取一份新快照，陈旧的会话无法复活陈旧的任务列表。

```mermaid
stateDiagram-v2
  direction LR
  [*] --> todo: todo_add
  [*] --> blocked: todo_add + depends_on
  blocked --> todo: 所有前置任务都已结案
  todo --> doing: todo_status / todo_note 带 state
  doing --> blocked: todo_status + blocker_cause
  blocked --> doing: todo_status
  doing --> review: 做完等签收
  todo --> review: todo_status
  review --> archived: todo_complete + evidence + signoff
  todo --> archived: todo_archive + reason
  doing --> archived: todo_archive + reason
  archived --> [*]
```

没有 `done`。处于 `review` 的前置任务不算完成，不会解锁依赖它的任务——只有 `todo_complete` 算。

```mermaid
flowchart TD
  snapshot["注入的快照<br/>计数 · review 与 blocked · doing 进度<br/>now.md · 最近 3 条日志摘要（带 ref）"] --> overview["todo_context overview<br/>tasks.total · log.total · revision"]
  overview --> tasks["action: tasks"]
  overview --> logs["action: logs（limit、cursor）<br/>ref · 时间 · 摘要"]
  overview --> task["action: task slug"]
  overview --> checkpoint["action: checkpoint"]
  logs --> log["action: log，ref #N<br/>只返回那一条全文"]
```

同样的动作在 `lanes-context` 命令行里都有（`overview` / `tasks` / `task` / `checkpoint` / `logs` / `log`）。任何命令都不会顺手把整份日志吐出来：索引是有界的，要正文得给 ref。

```mermaid
flowchart LR
  init["todo_init / todo_add<br/>language: en 或 zh，默认 en"] --> langfile["_todo/context/language"]
  langfile --> tmpl["template(lang)"]
  tmpl --> written["章节标题 · 占位句 · 索引链接标签<br/>· 交付记录字段"]
  written --> files["账本文件"]
  alias["别名表<br/>英文 + 旧中文"] --> read["快照 · reader · 命令行"]
  files --> read
```

## 工具

| 工具 | 作用 |
|---|---|
| `todo_list` | 列出任务与状态（可按状态筛），开工先调 |
| `todo_show` | 看某任务详情 |
| `todo_add` | 新建任务（slug kebab-case，唯一）；可选 `description`，即面板上那一行说明（缺省回落 title）；可选 `urgency` / `importance`（0–100 浮点）供四象限视图用，以及驱动派生紧急度的耗时估算 `effortHuman` / `effortAi`（专注小时）与 `aiDoable`，和驱动派生重要度的 `goals`（`profile.md` 里的目标 id） |
| `todo_edit` | 原地改调度元数据——`line` / `deadline` / `judge` / `urgency` / `importance` / `effortHuman` / `effortAi` / `aiDoable` / `goals` / `files` / 标题 / `milestones`（整份节点列表，每条 `{date, title, done}`）/ 人工 `priority` 覆盖；只传要改的字段，清空传 `null`。截止日改了、轨道重划了、四象限分数变了、耗时估算更准了、任务改服务另一个目标了、长任务要排节点了都走它，**不要手改 `tasks/<slug>.md`** |
| `todo_describe` | 只改那行说明（任务的 `description`）：重写 frontmatter 字段与 `tasks.md` 索引行，面板下次读取即更新；slug、状态与 `depends_on` 一概不动 |
| `todo_material` | `add` / `list` / `remove` 某天的资料引用；资料日期独立于任务截止日，可关联 slug，本地路径必须相对账本根，链接仅允许 HTTP/HTTPS |
| `todo_schedule` | `list` / `add` / `remove` 课表与会议条目（course / meeting / exam / event / block），存在 `_todo/schedule.md`。日程不是任务：没有状态，也不用签收 |
| `todo_profile` | 读取或更新 `_todo/profile.md`——本人的 About、目标权重表（派生重要度的判据）、信条、`Scoring` 评分系数（目标系数、依赖上限、未挂目标分、象限分界、每日专注小时、紧急度曲线），以及 `Behavior` 行为开关（是否注入提示词、是否附快照、是否展示到期看板、看板提前天数、快照字符上限）。全部不传即读取；传 `goals` / `creed` / `about` / `scoring` / `behavior` 只替换对应段落。面板标签栏右端的齿轮（设置整页）以及 DSH 设置对话框里的 dsh-lanes 分区编辑同一份文件 |
| `todo_status` | 改状态，同步详情 frontmatter / 索引 / 队列 |
| `todo_complete` | 结案归档，必须 `evidence` + `signoff` |
| `todo_archive` | 放弃归档，另需 `reason` |
| `todo_remove` | 直接删除一个条目（未归档或已归档都行）：同时清掉队列、`tasks.md` 索引和磁盘文件，另需 `reason`；删掉不留痕，需要留记录时用 `todo_complete` 或 `todo_archive` |
| `todo_note` | 往 `context/log.md` 追加流水；带 `slug` 时**插入该任务「## 进度」节末尾**（首次写入清掉模板占位句）；带 `state` 时**顺手推进状态机**（治“只 note 不改状态”） |
| `todo_checkpoint` | 覆盖写 `context/now.md`：当前目标 / 下一步 / 关键文件 |
| `todo_snapshot` | 只读：返回当前会注入提示词的那份快照（用来确认账本是不是又旧了）。它遵循 `Behavior` 开关：关掉提示词注入时直接说明没有注入；关掉快照时说明只注入规则；关掉到期提醒时不含 [Deadline board] |
| `todo_context` | 渐进式披露的按需读取：先 `overview`，再 `logs`（带稳定 ref 与游标的摘要）、`log`（单条全文）、`task` 或 `checkpoint` |
| `todo_doctor` | 双向一致性校验，返回 errors / warns |
| `todo_init` | 建 `_todo/` 骨架（只在用户要求时） |

所有工具都接受可选 `root`，可以对全局账本之外的另一份账本操作，例如：
`todo_doctor { root: "<ledger-root>" }`。

## 日期资料与来源会话

`todo_material` 把文件或链接挂到明确的 `date` 下，缺省为今天；不要用任务的 `updated` 代替资料日期，也不要把资料日期和 `deadline` 混为一谈。每条记录包含标题、目标、可选说明、可选任务 slug、创建时间和可选来源会话。目标文件仍留在原位置，日期文件只是索引。

新建任务或资料时，插件会从 DSH 当前执行环境自动捕获 `sessionId`，分别保存为任务 frontmatter 的可选 `sourceSession` 字段或资料记录的来源字段。旧任务没有这个字段仍可正常读取；资料目录不存在时投影返回空数组。删除资料引用不会删除目标文件。

## 命令行

安装后会得到一个 `lanes-context` 可执行入口，供脚本、编辑器或偏好命令行的 agent 使用。默认输出精简文本，`--json` 输出与工具一致的 envelope。

```powershell
lanes-context --action overview --root <ledger-root>
lanes-context --action logs --limit 5 --root <ledger-root>
lanes-context --action log --ref "#42" --root <ledger-root>
lanes-context --action task --slug <slug> --root <ledger-root>
lanes-context --action checkpoint --root <ledger-root>
```

`--action` 取值 `overview` / `tasks` / `task` / `checkpoint` / `logs` / `log`。退出码：`0` 成功（账本不存在也返回 `0` 并明确说明）、`1` 账本不一致或内部错误、`2` 参数非法。`--root` 缺省为全局账本 `$DSH_HOME/lanes`。

命令与工具共用同一套实现，因此边界一致：任何一条命令都不会意外把整份日志吐出来。

## 侧栏面板

<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/sidebar-panel.png" width="420" alt="日历页签：月网格，格子里带农历日，实心点按轨道配色标出截止日，顶部是 月 / 周 / 时间线 切换">

插件还会为全局账本提供一个侧栏面板：可以通过待复核任务、编辑任务、新建任务，全部走与工具同一套写入函数。
它是按需打开的：在右侧栏的引导胶囊（以插件名命名）点开之前，布局里不会多出任何东西；点开后作为一个侧栏标签页渲染。

- 三个视图共用一条标签栏，标签栏右端的齿轮打开设置页：

  | 视图 | 看什么 |
  |---|---|
  | **日历**（默认） | 一整块日历面，顶部 **月 / 周 / 时间线** 分段切换（和 Google 日历、Outlook 一样，不并排成两个标签）。**月**：实心彩点是任务截止日、按轨道配色；空心圈是日程条目，所以「这周有课」不会长得像「这周要交作业」。格子里还带农历日、节气或节日。单击看单日，Shift+单击扩展成范围，双击进当天详情页。点月份标题会缩小成年视图（十二个月 + 年份箭头），点某个月再放大回来。网格下方的日程会列出这一天的任务、资料**和课程**（时间、标题、地点）。**周**：课表式网格，周一~周日为列、小时为行。每门课按真实开始/结束分钟定位并成块（08:10–09:50 的课高 100 分钟，起点落在 08:00 刻度下方 10 分钟），每门课按标题哈希固定一种主题色，卡片显示「名称@地点」；设了 `termStart` 时表头显示第几周；今天列着色；时间冲突的课横向分道并排；当周到期的任务放在顶部“全天”栏并带 `⚑`；全天栏下另有一条**截止**带列出当周截止日，带时刻的截止还会在该列时间轴上画一个带标签的点。纵轴按当周实际用到的时段自适应。法定节假日当天的课自动消失，并在表头标出节日名。**时间线**：长任务画成横向轨道，画布可横向滚动、顶部一排月份刻度；凡有里程碑或截止日的任务各占一行，从首个节点到截止日一条线，里程碑是节点（实心=已完成，红色=逾期），截止日一个标记，另有一条贯穿的「今天」竖线。 |
  | **全部** | 状态板：`doing` / `todo` / `review` / `blocked`，各带计数，`review` 行带「通过」按钮；有里程碑的行还显示 `x/y`。点任意一行进入该任务看板。 |
  | **四象限** | 艾森豪威尔视图：把所有活跃任务按「紧急」(x) 和「重要」(y) 画成散点，两者都是 0–100 浮点，以 50 为界分成四象限（重要且紧急 / 重要不紧急 / 紧急不重要 / 不重要不紧急）。每个圆点是一个待办，点开详情卡可直接「编辑」进同一个任务编辑页，也可以「四象限不显示」把点收起来（写 `matrixHidden`，任务仍在账本里），顶部「显示已隐藏 N 个」可再放回来。设了 `effortHuman` 的任务，紧急度由「剩余专注小时 ÷ 该估算」**派生**，并按 `effortAi` 平滑混合：时间充裕时人做节奏占主导，越临近截止 AI 这条捷径权重越高，逾期直接顶到 100；`aiDoable: false`（高考/考研/答辩/面试）表示 AI 帮不上、不计捷径。重要度同样不靠手填，而是对着 `_todo/profile.md`——本人自己的长期目标与权重——来判：任务继承它所挂靠目标中的最高权重，再按「有多少任务依赖它」加一点杠杆。两条派生都是不调模型的确定性政策，分数不会在会话之间漂移。没有估算、没有挂目标的旧任务仍按截止日期（推紧急）和轨道（推重要）落点。 |

  <p>
  <img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/all-tab.png" width="320" alt="全部页签：四个可折叠的状态分组，带计数、里程碑进度与待复核行的「通过」按钮">
  <img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/matrix.png" width="320" alt="四象限页签：四象限散点，每个象限带计数，一个圆点一个任务">
  </p>

- 标签栏右端的齿轮把整个面板换成**设置**整页（不是浮层弹窗），返回键回到原来打开的视图。设置页分四个 tab：**目标**（目标表单独占，不再和评分系数平铺在一起）、**评分**（关于我、信条、全部系数含原先只能在工具里改的三个曲线系数，并可恢复宿主下发的内置值）、**行为**（是否注入提示词；是否附每轮快照；是否展示到期提醒；看板向前看几天；快照字符上限）、**数据**（账本目录与重新读取）。行为开关由宿主在拼提示词时读取，所以保存后从下一轮对话生效，不用重启。保存走 `/lanes/profile`，与 `todo_profile` 是同一套处理。同一页也注册为 DSH 自带设置对话框里的 **dsh-lanes** 分区，不打开侧栏面板也能改。
- 点任意任务——**全部**里的一行、某天日程里的一行、日历**时间线**模式下的一条轨道——打开的是这个任务的**看板**整页，因为任务不只有「编辑」这一件事。看板显示状态、轨道、截止日（带时刻时一起显示）、剩余天数、优先级与目标；一条从首个节点到截止日的迷你时间线；里程碑清单（可在看板上直接勾选，不必进编辑）；**资料与资源**（网页链接、本地文件引用、DSH 对话，可就地增删）；以及只读进度日志。顶部动作是这个任务真正会做的事：改状态、复制 slug、打开来源对话、**编辑**。资料只存路由不复制内容：链接存 URL、文件存相对账本根的路径（禁 `..`）、对话存 session id，看板不会把指向的东西再存一份。**编辑**页含标题、描述、状态、轨道、截止日**与可选时刻**、裁判、优先级覆盖、紧急度、重要度、工时估算、AI 可做、`matrixHidden`、目标标签、相关文件，外加正文的目标 / 子项（真勾选框）/ 验收标准 / 阻塞四段、每个节点一行的里程碑，以及只读的进度日志。保存走 `todo_edit`、`todo_status` 与分段写入器，索引与队列不会和文件脱节；`slug` 创建后不可改。齿轮旁的 `+` 用于新建任务。
- 长任务的节点留在任务自己身上：任务文件里一个 `## 里程碑` 段，每行 `- [ ] YYYY-MM-DD 标题`。里程碑可以单独勾选完成而不改变任务自身状态；状态板行与日程行显示 `x/y`，每轮快照只报最近的待办节点（所以每周实验报告不会把到期看板刷爆），日历的时间线模式把它们画出来。
- 截止日可以只到天（`YYYY-MM-DD`），也可以带时刻（`YYYY-MM-DD HH:mm`）；日历格子、范围与优先级判断一律只取日期部分，只有周视图和任务看板用时刻。
- 状态板顺序固定：`doing` 在最前，然后 `todo`、`review`、`blocked`；空分区保留占位而不是消失。
- 面板只通过 `todo_edit` / `todo_status` / `todo_add` 与分段写入器写账本，与工具是同一套函数，绝不手改 markdown。轮询只在面板可见时进行（每 5 秒一次），关掉或切到后台就不耗资源。
- 账本根之上没有 `_todo/`、或账本文件互相矛盾时，面板直接说明，不去猜。后者跑一次 `todo_doctor` 修。
- 带来源的任务和资料显示「来源」按钮，通过 DSH 公开的 `sessions.open(id)` 跳回原对话；宿主不支持时按钮禁用，不依赖私有 DOM 或猜测 URL。资料按自己的 `date` 归集，与任务 `deadline` 相互独立。

`review` 分区里每条都带一个**通过**动作。从面板通过一个待复核任务，走的是与 `todo_complete` 相同的归档路径，
把这次点击同时记为验收证据和签收（`accepted from the ledger panel at <ISO 时间戳>`）。只有 `review` 态的任务
可以这样通过，其他状态会被拒绝并在面板内联报错，而不是抛异常。

### 浮动面板

输入框下方的书本入口可打开可移动、可缩放的 Todo Ledger 浮动面板：拖动标题栏移动窗口，拖动右下角
握把调整大小。这是查看账本的另一种方式，原有右侧栏面板仍可使用；它把同一个面板（标签栏、各视图与
设置页）装进一个标题栏已写明名称的窗口里。浮动面板的文案跟随宿主语言。所有背景、边框与状态颜色都取自
宿主主题 token，所以窗口会跟随当前主题（亮色、暗色或自定义主题），不自带一套配色。

<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/floating-panel.png" width="360" alt="浮动面板：标题栏可拖动移动窗口，下面是状态计数，右下角握把可缩放">

浏览器本地存储保存浮动面板经视口边界限制后的窗口框（位置与尺寸），并在再次打开时恢复。
显示状态和账本内容不会保存在本地存储中：打开面板时读取当前账本，而不是恢复上次的内容。

每个状态分组可以折叠：点击分组标题即可收起。点击状态计数会展开该分组，并把它的标题滚到列表
顶部——长队列下这就是导航方式。只有任务列表滚动，计数行与页脚保持不动。

面板在任何会话、任何工作区里读到的都是同一份全局账本，所以切会话看到的是同一批任务，而不是另一个仓库的清单。把焦点切回窗口时会重新读一次账本；悬浮窗跟着当前最前面的会话走，所以它上面的「来源」链接对的是眼下这个会话。

面板对接五条宿主路由；其中只有投影是只读的：

| 路由 | 作用 |
|---|---|
| `/lanes/projection` | 返回全局账本的投影（只读） |
| `/lanes/complete?slug=<slug>` | 通过一个 `review` 任务 |
| `/lanes/profile`（GET）/ `/lanes/profile`（POST） | 读取资料、内置默认值与账本目录；保存资料 |
| `/lanes/task?slug=<slug>`（GET）/ `/lanes/task`（POST） | 读一个任务；保存其元数据、状态与正文各段 |
| `/lanes/task-create`（POST） | 通过 `todo_add` 新建一个任务 |

面板在投影与「通过」请求上会带 `?sessionId=<id>`，便于宿主日志看出是哪个会话发起的；服务端不读它——一台机器只有一份账本。

安装或更新宿主侧代码后需要重启宿主；面板本身是包里自带的纯客户端 JavaScript，没有构建步骤，刷新页面即可出现。

## 任务依赖

任务可以等别的任务。给 `todo_add` 传 `depends_on`（slug 列表），这个任务就会以 `blocked` +
`blocker_cause: dependency` 建出来，直到所有前驱都被**正式完成**；如果前驱当时已经完成，它直接就是 `todo`。

```mermaid
graph LR
  spec["设计 API 契约<br/>todo"] --> impl["实现接口<br/>blocked"]
  spec --> form["接上表单<br/>blocked"]
  impl --> notes["写发布说明<br/>blocked"]
  form --> notes
  legacy["迁移旧配置加载器<br/>blocked, manual"]
```

完成 `spec` 会在同一次调用里把 `impl` 和 `form` 提升为 `todo`；`notes` 要等两个前驱都完成——只完成一个不够。
`legacy` 没有前驱，它的 `blocker_cause: manual` 意味着任何签收都不会自动解除它。

- **只认正式完成**：前驱处于 `review` 不算，被丢弃（dropped）的归档也不算；只有 `todo_complete`——或面板上的「通过」——才解锁。
- **创建时就校验**：未知、已被丢弃、自引用、成环的前驱都会被拒绝；`dependency` 却没有前驱同样被拒。
- **可修**：`todo_doctor` 会报出与归档不一致的依赖字段。

## 上下文是怎么留下来的

1. 每次组装系统提示时，插件解析全局账本根（`$LANES_ROOT`，否则 `$DSH_HOME/lanes`），按顺序注入：
   - **账本根** 与 **账本最后写入：X 前**（取 `tasks.md` 的 mtime）；
   - **记账陈旧度**：本会话最后一次 `todo_*` 写的是哪个工具，此后又发生多少次工具调用、其中多少是写入类；写入类 ≥3 时打 ⚠ 要求先补账再继续；
   - **任务总计**（四态计数），随后是 **[Deadline board]**——最多 8 条逾期或落在 `alarmDays` 内的截止日，带轨道与剩余天数，并标 `(raise this in your reply)`；
   - **[Next milestone]**——14 天窗口内每个任务最近的待办节点，最多 3 行，避免每周实验报告把到期看板刷爆；
   - **[Lane D]**——无裁判任务占用的额度与是否还有空位；
   - **待签收 review**（带 `(Nd)` 挂了几天）与 **阻塞 blocked** 的 slug；
   - **doing 任务的进度**（最多 6 条）：该任务 `## Progress` 节**最后一条**真实内容（≤80 字）与阻塞原因；状态 ≥2 天没变会标 `(state unchanged for Nd)`；模板占位句一律过滤；
   - `context/now.md` 的目标与下一步，以及最近 3 条流水（带 ref）。
2. 每轮结束（`agent/turn-stopping`）按 **turn 边界**统计本轮写入类操作：≥3 次就自动往
   `context/log.md` 补一条事实流水（工具次数 / 写入类次数 / 状态推进次数），不编语义。
   本轮只有 note 没有状态推进时，会明确写「状态机没推进」。**刻意不以「最后一次 todo 写入」
   为起点**——否则收尾一条 `todo_note` 会把计数清零，掩盖「本轮猛改一堆文件、只留一句 note」。
3. `todo_checkpoint` 写结论（不是大段原文）；`todo_note` 记零碎发现；写操作自动追加流水。
4. 会话被压缩、换新会话、重启 DSH 之后，下一个回合的提示里仍然带着这份快照 → 接着干。
5. 没有 `_todo/` 时只注入规则并提示可以用 `todo_init`，不会擅自建目录。

> 还没解决的那一半：语义摘要仍要模型自己写。插件能做的是把「账本旧了」变成提示里的
> 事实和 ⚠，而不是替模型编造结论。

## 配置

`cordis.patch.yml` 里这一行可以改：

```yaml
- id: lanes
  name: './lib/index.js'
  config:
    root: "<ledger-root>"              # 可选：固定账本根（含 `_todo/` 的目录）
    sectionOrder: 180                  # 提示段排序，默认 180
    maxSnapshotChars: 4000             # 快照上限，默认 4000
```

不填 `root` 时，所有会话共用一份全局账本 `$DSH_HOME/lanes`（`$LANES_ROOT` 可覆盖；未设 `DSH_HOME` 时为 `~/.dsh/lanes`）。工作目录不再参与解析。

### 从 `dsh-rails` 升级

0.5.1 及更早的版本以 `dsh-rails` 发布，账本目录也是 `$DSH_HOME/rails`。升级时什么都不搬：已有的 `$DSH_HOME/rails` 账本会被找到并继续使用，不会在旁边另建一个空的 `lanes` 目录；`$RAILS_ROOT` 与 `$LANES_ROOT` 同样有效，`/rails/*` 路由改为 `/lanes/*`，旧存储键下的浮动面板位置会被读一次、然后改写为新键。要搬迁账本，请在 DSH 停止时重命名目录，或用 `root` 指到新位置。

## 验证

无依赖、无构建步骤；测试都是普通 `node` 脚本，不需要 DSH 就能跑。

```powershell
npm test                 # 等同于 node test/all.mjs，逐个跑 test/*.mjs
node test/smoke.mjs      # 只跑一个
node bin/lanes-context.mjs --action overview   # 只读 CLI 冒烟
npm run preflight        # 发布闸门：版本、changelog、files、元数据、无本机路径、工作区干净
```

`npm publish` 会先跑 `prepublishOnly`（`npm test && npm run preflight`）：版本没对上、CHANGELOG 缺条目、
混进本机绝对路径、或工作区没提交，都会直接拦住发布，而不是带病上线。

覆盖：提示段注册与快照渲染、18 个工具 schema、init→add→status→note→checkpoint→doctor→complete/archive
全流程、缺 `signoff` 拒绝结案；`depends_on` 解锁、`todo_edit` 元数据、按日材料、日程层、面板接受、
面板投影、五条 `/lanes/*` 路由、里程碑与资料解析及分段写入、任务详情/保存/新建桥接，以及每轮快照的「下一里程碑」行。
面板测试用一个可重渲染的 React shim 驱动侧栏：`calendar.mjs`、`tabs.mjs`、`keyboard.mjs` 覆盖月历、
三个视图与范围选择（月/周/时间线在同一 tab 内切换）、网格键盘模型（含月份选择器、“+N”溢出标记和相对日期标签），
`editor.mjs` 覆盖任务看板、时间线轨道与任务编辑页的读取/保存/新建闭环，`floating-panel.mjs` 覆盖浮动窗口。

测试只写 `$LANES_ROOT` 指向的临时账本，绝不碰全局账本。

## 卸载

```powershell
plugin_manager remove_bundle --target dsh-lanes
```

插件只删自己的注册；`_todo/` 目录（含 context/）不会被删。
