# dsh-lanes

<p align="center">
  <img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/banner.png" alt="dsh-lanes：The AI can finish it. It still can't close it.">
</p>

[![npm](https://img.shields.io/npm/v/dsh-lanes?style=flat-square)](https://www.npmjs.com/package/dsh-lanes)
[![release](https://img.shields.io/github/v/tag/qiyuxi24/dsh-lanes?sort=semver&style=flat-square)](https://github.com/qiyuxi24/dsh-lanes/tags)
[![license](https://img.shields.io/github/license/qiyuxi24/dsh-lanes?style=flat-square)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D22-339933?style=flat-square)](https://nodejs.org)
[![for DeepSeek Harness](https://img.shields.io/badge/for-DeepSeek%20Harness-4B7BEC?style=flat-square)](https://github.com/deepseek-ai)
[![standard-readme compliant](https://img.shields.io/badge/readme%20style-standard-brightgreen.svg?style=flat-square)](https://github.com/RichardLitt/standard-readme)

为 DeepSeek Harness 提供持久化任务与上下文：常驻提示词、21 个工具、派生课表与侧栏面板。

一个能活过对话本身的任务账本。任务以纯 Markdown 存在全局的一份 `_todo/` 目录里，所以它熬得过换会话、压缩和重启，用任何文本编辑器都能读、能 grep。

*The AI can finish it. It still can't close it.* 活是模型干的，但任务只有在负责人验收之后才算结案，而且要带证据和本人的签字。这条边界正是账本存在的意义，插件也刻意让交接不至于变成一次盲点式的点击。

## 目录

- [背景](#背景)
- [安装](#安装)
- [用法](#用法)
- [架构](#架构)
- [功能](#功能)
- [面板](#面板)
- [账本](#账本)
- [配置](#配置)
- [文档](#文档)
- [API](#api)
- [维护者](#维护者)
- [致谢](#致谢)
- [贡献](#贡献)
- [许可](#许可)

## 背景

常见做法是把任务清单写在 skill 或 `AGENTS.md` 里。模型得记得去读，而系统的 `todo_write` 清单每轮被覆盖一次，所以第一次压缩之后进度就没了。

dsh-lanes 把清单搬到能留下来的地方，并且自己把它塞回提示词。由此有四条原则：

- **一直在场。** 宿主级 `systemPrompt.section`，不是要加载的文件，没有「忘了读」这一步。
- **熬得过压缩。** 状态落在 `_todo/` 里，每次装配提示词都重新生成一份快照，陈旧的会话复活不了陈旧的清单。
- **原生工具。** 21 个 `todo_*` 工具，schema 校验、错误可读，不用自己拼命令。
- **负责人签收。** agent 可以把活推到 `review`，但结案要负责人本人的原话。只有负责人能接受。

除了怎么落地，这份账本还围绕 **SMART** 五条来组织，每一条都有明确的落点：**具体（Specific）** 落在标题、描述和子任务；**可衡量（Measurable）** 落在验收标准和里程碑；**可实现（Achievable）** 落在 `effortHuman` / `effortAi` 工作量估计，并与实际可用的专注小时对照；**相关（Relevant）** 落在 `profile.md` 的目标权重；**有时限（Time-bound）** 落在截止日。准备度从这些事实派生、从不存储，任务编辑器会显示还缺哪几项（`SMART 3/5 · 缺：可衡量、有时限`），但绝不阻止保存。同一条原则也上移一层：`profile.md` 里每个目标都带 `metric` 与目标百分比 `target`，`goalProgress` 据此报"实际 vs 目标"，把达标标成 `met`、把过了 `horizon` 还没达标的标成 `overdue`。`explore` 轨道按设计豁免「有时限」：它没有判官，也没有截止日。

## 安装

需要 DeepSeek Harness `0.2.3` 到 `0.3.x` 与 Node `>= 22`。没有别的：无依赖、无构建步骤、无安装脚本。
下限不是凑数：`0.2.3` 是第一个会在分发前先做请求准入的宿主，面板路由正是在那道检查之后。在
`0.1.x` 和 `0.2.0`–`0.2.2` 上它们会被绕过检查直接可达，所以那些版本是明确拒绝，而不是「没测过」。

```powershell
plugin_manager install_bundle --target "dsh-lanes"
```

<details>
<summary>从本地目录 / Git 安装，或手动复制</summary>

```powershell
plugin_manager install_bundle --target "<path-to-plugin>"
plugin_manager install_bundle --target "git+https://github.com/qiyuxi24/dsh-lanes.git"
```

手动装：把目录复制到 `$HOME/.dsh/profiles/<profile>/node_modules/dsh-lanes`，再在 profile 的 `cordis.patch.yml` 追加：

```yaml
- insert:
    - id: lanes
      name: './lib/index.js'
```

人类也可以走 Web 插件页的「添加插件」，或命令行：

```powershell
dsh plugin --profile <profile> add dsh-lanes
```

</details>

安装或更新后要重启 DSH：宿主侧那一半在启动时加载。面板是纯客户端 JavaScript，刷新页面即可出现。

## 用法

装好即用。之后每个新会话都会多出一段 `[lanes · cross-session tasks and context (injected by dsh-lanes)]` 提示词，并多出全部 21 个工具。agent 通过 `todo_context` / `todo_list` 读账本，通过 `todo_add`、`todo_status`、`todo_complete` 等写入。

```text
todo_add   title: "发布 v0.8"   line: "B"   deadline: "2026-12-20"   effortHuman: 3
todo_status slug: "ship-v08"   state: "review"   review_request: "跑 npm test；确认面板能渲染。"
```

纯面板的流程也可以：在侧栏里新建、编辑、接受、丢弃，完全不经过一次工具调用。

### 命令行

包会装一个 `lanes-context` 二进制，给脚本、编辑器或更喜欢 shell 的 agent 用。默认打印紧凑文本；`--json` 打印和工具一致的 envelope。

```powershell
lanes-context --action overview
lanes-context --action logs --limit 5
lanes-context --action task --slug ship-v08
```

`--action` 取 `overview` / `tasks` / `task` / `checkpoint` / `logs` / `log`。退出码：`0` 成功（账本缺失也退出 `0` 并说明），`1` 账本不一致或内部错误，`2` 参数非法。

## 架构

dsh-lanes 是一个宿主插件，三张面朝向同一份纯 Markdown 账本。模型不直接碰文件：提示词段落和 21 个工具是唯一的入口，浏览器面板则只通过 `/lanes/*` 路由和宿主对话。所有写入都汇到同一套函数，任务文件因此始终是唯一真源。

```mermaid
flowchart LR
  U(["负责人"])
  subgraph DSH["DeepSeek Harness"]
    direction TB
    AG["Agent / 模型"]
    PS["提示词段落<br/>每步注入"]
    TL["21 个 todo_* 工具"]
    RT["/lanes/* 路由"]
  end
  LD[("_todo/ 账本<br/>纯 Markdown")]
  PN["侧栏面板<br/>（浏览器）"]

  U --> AG
  U --> PN
  PS -.-> AG
  AG <--> TL
  TL <--> LD
  PN <--> RT
  RT <--> LD
```

库内部是一条严格的单向依赖：箭头从易变的代码指向稳定的原语，从不反向。工具和路由可以调用例；用例可以调领域助手；助手绝不能向上伸手。`test/layering.mjs` 把这张图钉死，规则不会悄悄腐坏。

```mermaid
flowchart TB
  L5["L5 · 组装<br/>index.js"]
  L4["L4 · 适配<br/>tools · prompt · routes · bin"]
  L3["L3 · 用例<br/>task-repo · completion · snapshot · projection · archive"]
  L2["L2 · 领域<br/>profile · schedule · materials · urgency · importance"]
  L1["L1 · 原语<br/>frontmatter · ledger-markdown · dates"]
  L0["L0 · 基座<br/>format · defaults · home · holidays · paths"]
  CL["client.js<br/>（浏览器，仅 HTTP）"]
  L5 --> L4 --> L3 --> L2 --> L1 --> L0
  CL -. "/lanes/*" .-> L4
```

面板边界是整个代码里最干净的一道缝：`client.js` 是独立的 `__ModuleLoader__` 模块，从不 import `lib/`。完整的层次图和模块表见 [docs/architecture.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/architecture.md)。

### 负责人签收

整套账本围绕的就是「agent 交给负责人」这一条流程。活可以由模型干完、提交复核，但只有负责人能结案：

```mermaid
sequenceDiagram
  autonumber
  participant A as Agent
  participant L as "_todo/ 账本"
  participant P as 面板
  participant O as 负责人
  A->>L: todo_status review（带 review_request）
  L-->>P: projection 带出复核要求
  P-->>O: 通过按钮，附上要核对的点
  O->>P: 通过
  P->>L: 带 evidence + signoff 归档
  L-->>O: 任务结案
```

## 功能

| 能力 | 你得到什么 |
|---|---|
| **常驻提示词** | 每一步都在的宿主级提示词段落，外加一份每轮刷新的快照：到期、进行中、待复核各是什么。 |
| **抗压缩状态** | 每次装配都从 `_todo/` 重建账本，长会话不会和磁盘脱节。 |
| **21 个原生工具** | 读、写、日程、目标、资料、复盘各就各位，每个都带 JSON schema 和可读错误。 |
| **派生评分** | 紧急度与重要度由截止日、工时、可 AI 化程度和目标权重算出，从不手填，也不会漂移。 |
| **负责人签收** | `review` 是唯一的结案前状态，结案必须同时带 `evidence` 与负责人的 `signoff`。 |
| **三个面板视图** | 日历（月 / 周 / 时间线）、状态板、艾森豪威尔四象限，全在同一份账本上。 |
| **宿主集成** | 面板路由、`uiWorkspace.openSession` 会话深链（老宿主回落到 `sessions.open`）、可订阅的 iCalendar 日历源。 |
| **两种语言** | 脚手架有中英两种写法，按账本选择，两种都能读回。 |

## 面板

三个视图共用一条标签栏，右端的齿轮打开设置页。

| 视图 | 看什么 |
|---|---|
| **日历** | 月网格、周课表或时间线，在原地切换。时间线默认是**议程**——按周分组的日期脊柱，一行一件事，带剩余天数，没有单一截止日的区间压缩进底部的「一直在进行」条；需要看真正有跨度的计划时再切到横向泳道（支持父子任务嵌套与拖选缩放，按 2 周 / 30 天 / 3 月 / 全部 分窗）。截止日是实心点、按分类配色，空心圈是课程，格子里还带农历日。 |
| **全部** | 状态板：进行中、待办、待复核、阻塞，各带计数，待复核的行带「通过」按钮。 |
| **四象限** | 每个活跃任务按紧急度对重要度落点，分四象限。两个分数都是派生的，从不手填。 |

<p>
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/sidebar-panel.png" width="440" alt="日历页签：月网格，格子里带农历日，实心点按分类配色标出截止日，顶部是 月 / 周 / 时间线 切换">
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/all-tab.png" width="330" alt="全部页签：四个可折叠的状态分组，带计数、里程碑进度与待复核行的「通过」按钮">
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/matrix.png" width="330" alt="四象限页签：四象限散点，每个象限带计数，一个圆点一个任务">
</p>

点任务打开它的看板：状态、截止日、可以就地勾的里程碑、资料与资源、以及只读的进度日志。看板的**编辑**页走的是与工具同一套函数，所以索引和队列不会和文件脱节。输入框下方的书本入口把同一个面板打开成一个可移动、可缩放的浮窗。

视图细节、宿主路由和设置页见 [docs/panel.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/panel.md)。

## 账本

每台机器一份全局的 `_todo/` 目录，默认在 `$DSH_HOME/lanes`。工作目录不再参与解析：在一个项目里加的任务，从任何别的项目都看得见。

```
_todo/
├── todo.md              生成的队列（源自 tasks/）
├── tasks.md             生成的索引（源自 tasks/）
├── tasks/<slug>.md      一个任务：目标、子项、验收、进度、阻塞、资源
├── archived/            结案记录，含签收原话
├── schedule.md          从任务派生的只读课表缓存（时间规则写在任务上）
├── profile.md           目标与权重、评分系数、行为开关、颜色覆盖
├── materials/           按日期归集的资料引用，一天一个文件
└── context/             now.md（当前目标）、log.md（追加式流水）、backups/
```

状态只有 `todo`、`doing`、`blocked`、`review`。没有 `done`：`review` 表示做完了在等负责人。只有正式完成才会解锁依赖它的任务，`review` 不算。

```mermaid
stateDiagram-v2
  [*] --> todo
  todo --> doing: 开始
  todo --> blocked: 等别人
  doing --> blocked: 等别人
  doing --> review: 做完了
  blocked --> doing: 解除阻塞
  review --> doing: 要求修改
  review --> archived: 负责人接受（证据 + 签字）
  todo --> archived: 丢弃（带原因）
  archived --> review: 撤销归档
```

脚手架有中英两种写法。`todo_init` 与 `todo_add` 接受可选的 `language`，插件此后按所选形式写入，两种写法都能读回来。不传时，**新建**账本跟随宿主语言——中文宿主直接得到中文脚手架，而不是把英文标题写死进每个任务文件；已有账本则保留它已经记录过的语言。

### 短名称，长描述

每个任务有上下两层文字。`title` 是名称：几个词、祈使句、尽量短，这样看板、日历、四象限和提示词快照才好扫。`description` 是详细描述，打开任务时显示在标题下方。改名用 `todo_edit title`，改详细描述用 `todo_describe`。索引、日历卡片、提示词快照和 iCalendar 订阅都只用短标题，不塞整段描述。

### 手动确认完成

任务的设计是 agent 干活、你来结案。活干完了，agent 把任务移到 `review`，并写一段复核要求：验收什么、在哪、怎么查。要结案，打开这个任务，在它的复核行或看板上点 **通过**，看板会让你填两栏：你实际检查了什么、以及一句你自己的话。这两段会原样写进交付记录，任务随之归档。没有单独的「标记完成」步骤，agent 也不能自己把任务关掉；缺任何一栏，面板的路由会直接拒绝——所以结案不可能是一次没人签过的点击。

<p>
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/signoff-form.png" width="540" alt="复核任务上的签收表单：一栏写你实际检查了什么，一栏写你自己的话，然后是确认按钮">
</p>

## 配置

`cordis.patch.yml` 里这一行可以改：

```yaml
- id: lanes
  name: './lib/index.js'
  config:
    root: "<ledger-root>"     # 可选：固定账本根（含 `_todo/` 的目录）
    sectionOrder: 180         # 提示段排序，默认 180
    maxSnapshotChars: 4000    # 快照上限，默认 4000
```

`$LANES_ROOT` 可以覆盖默认位置，未设 `DSH_HOME` 时用 `~/.dsh/lanes`。行为开关（是否注入提示词段落、是否附快照、是否展示到期提醒、提醒向前看几天）写在 `_todo/profile.md` 里，也可以在面板的设置页改。它们在拼提示词时被读取，所以保存后从下一轮对话生效，不用重启。面板里每个任务、日程、四象限的颜色也能在设置页的「外观」里改，默认跟随宿主主题，可覆盖成主题色或自定义 hex，写进 `profile.md` 的 `## Colors`。

## 文档

| | |
|---|---|
| [工具](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/tools.md) | 21 个 `todo_*` 工具、账本格式、以及 `lanes-context` 命令行 |
| [面板](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/panel.md) | 三个视图、任务看板、浮动窗口、宿主路由 |
| [同类项目](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/landscape.md) | 同类 agent 任务台账在持久化、签核、评分与时间模型上的对比，以及由此确定的设计取舍 |
| [上下文](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/context.md) | 注入的快照里有什么、留存怎么工作、依赖模型 |
| [架构](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/architecture.md) | 层次模型、单向依赖规则、模块表 |
| [开发](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/development.md) | 仓库结构、测试、发布检查、从 `dsh-rails` 升级 |

## API

插件对外的面就是 21 个 `todo_*` 工具，加上只读的 `lanes-context` 命令行。两者共用一套实现，所以一个工具和它对应的 CLI 动作行为一致。

<details>
<summary><strong>全部 21 个工具</strong></summary>

| 分组 | 工具 |
|---|---|
| 读 | `todo_context` · `todo_list` · `todo_show` · `todo_snapshot` · `todo_doctor` · `todo_review` |
| 写 | `todo_add` · `todo_describe` · `todo_edit` · `todo_status` · `todo_complete` · `todo_archive` · `todo_remove` · `todo_restore` |
| 日程与资料 | `todo_schedule` · `todo_material` |
| 目标与上下文 | `todo_profile` · `todo_note` · `todo_checkpoint` · `todo_alarm` |
| 初始化 | `todo_init` |

</details>

每个工具都接受可选的 `root`，用来操作全局账本之外的账本；`todo_doctor { root: "<ledger-root>" }` 是一致性检查。完整签名与注意事项见 [docs/tools.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/tools.md)。

## 维护者

- [@qiyuxi24](https://github.com/qiyuxi24)

## 致谢

- 脱胎于 [dsh-todo-ledger](https://github.com/haruri03/dsh-todo-ledger)，其 MIT 声明保留在 [LICENSE](LICENSE)。
- 构建在 [DeepSeek Harness](https://github.com/deepseek-ai) 的插件 API 之上。
- `assets/` 里的封面与截图属于本仓库。

## 贡献

问题、bug 与功能建议都欢迎提到 [issue tracker](https://github.com/qiyuxi24/dsh-lanes/issues)。接受 PR。

发 PR 前请先跑 `npm test`。测试不依赖宿主，走的是真实代码路径，改坏了账本、面板或某个工具都会在那里先暴露。仓库无依赖、无构建步骤，请保持这样。仓库规则见 [docs/development.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/development.md) 与 [AGENTS.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/AGENTS.md)。

## 许可

[MIT](LICENSE) © the dsh-lanes contributors。脱胎于 [dsh-todo-ledger](https://github.com/haruri03/dsh-todo-ledger)，原始 MIT 声明保留在 [LICENSE](LICENSE) 文件中。
