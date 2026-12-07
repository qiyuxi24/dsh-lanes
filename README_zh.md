# dsh-lanes

![dsh-lanes 封面](https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/banner.png)

[![npm](https://img.shields.io/npm/v/dsh-lanes)](https://www.npmjs.com/package/dsh-lanes) [![release](https://img.shields.io/github/v/tag/qiyuxi24/dsh-lanes?sort=semver)](https://github.com/qiyuxi24/dsh-lanes/tags) [![license](https://img.shields.io/github/license/qiyuxi24/dsh-lanes)](LICENSE)

[English](README.md) | [中文](README_zh.md)

一个给 DeepSeek Harness 用的任务账本，能活过对话本身。

任务以纯 Markdown 存在全局的一份 `_todo/` 目录里，所以它熬得过换会话、压缩和重启。插件用三种方式
把这份账本摆到模型面前：每一步都在的提示词段落、19 个原生 `todo_*` 工具，以及一个带日历、周课表和
艾森豪威尔四象限的侧栏面板。

<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/sidebar-panel.png" width="440" alt="日历页签：月网格，格子里带农历日，实心点按轨道配色标出截止日，顶部是 月 / 周 / 时间线 切换">

## 为什么

常见的做法是把任务清单写在 skill 或 `AGENTS.md` 里。模型得记得去读，而系统的 `todo_write` 清单每轮
被覆盖一次，所以第一次压缩之后进度就没了。

这个插件把清单搬到能留下来的地方，并且自己把它塞回提示词：

- **一直在场。** 宿主级 `systemPrompt.section`，不是要加载的文件，没有「忘了读」这一步。
- **熬得过压缩。** 状态落在 `_todo/` 里，每次装配提示词都重新生成一份快照，陈旧的会话复活不了陈旧的清单。
- **不用自己拼命令。** 19 个工具，schema 校验，错误可读。

## 安装

需要 DeepSeek Harness `0.1.0` 到 `0.2.x` 与 Node `>= 22`。没有别的：无依赖、无构建步骤、无安装脚本。

```powershell
plugin_manager install_bundle --target "dsh-lanes"
```

也可以从本地目录或 Git 装：

```powershell
plugin_manager install_bundle --target "<path-to-plugin>"
plugin_manager install_bundle --target "git+https://github.com/qiyuxi24/dsh-lanes.git"
```

<details>
<summary>手动复制，以及 Web / 命令行两种等价操作</summary>

把目录复制到 `$HOME/.dsh/profiles/<profile>/node_modules/dsh-lanes`，再在 profile 的
`cordis.patch.yml` 追加：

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

之后每个新会话都会多出一段 `[lanes · cross-session tasks and context (injected by dsh-lanes)]` 提示词
（面向模型的文本一律英文），工具列表里多出：

`todo_context / todo_list / todo_add / todo_describe / todo_edit / todo_material / todo_schedule /
todo_profile / todo_show / todo_status / todo_complete / todo_archive / todo_remove / todo_note /
todo_checkpoint / todo_snapshot / todo_doctor / todo_init / todo_alarm / todo_restore`

这段提示词里有两条规矩决定人机交接：把任务移到 `review` 时要带 `review_request`（owner 需要验收什么、
怎么验），面板会把它显示在「通过」按钮旁边，签字不再是盲点；面板里的写入不经过 agent 的工具，所以注入的
快照会用 `[Owner actions in the panel since your last ledger write]` 报出 owner 刚做的接受 / 丢弃 /
恢复 / 保存，agent 不会把 owner 刚做过的事重做一遍。

## 面板

三个视图共用一条标签栏，右端的齿轮打开设置页。

| 视图 | 看什么 |
|---|---|
| **日历** | 月网格、周课表或长任务时间线，在原地切换。截止日是实心点、按轨道配色，空心圈是课程，格子里还带农历日。 |
| **全部** | 状态板：进行中、待办、待复核、阻塞，各带计数，待复核的行带「通过」按钮。 |
| **四象限** | 每个活跃任务按紧急度对重要度落点，分四象限。两个分数都是派生的，从不手填。 |

<p>
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/all-tab.png" width="330" alt="全部页签：四个可折叠的状态分组，带计数、里程碑进度与待复核行的「通过」按钮">
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/matrix.png" width="330" alt="四象限页签：四象限散点，每个象限带计数，一个圆点一个任务">
</p>

点任务打开它的看板：状态、截止日、可以就地勾的里程碑、资料与资源、以及只读的进度日志。看板的**编辑**
页走的是与工具同一套函数，所以索引和队列不会和文件脱节。输入框下方的书本入口把同一个面板打开成一个
可移动、可缩放的浮窗。

视图细节、五条宿主路由和设置页见 [docs/panel.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/panel.md)。

## 账本

每台机器一份全局的 `_todo/` 目录，默认在 `$DSH_HOME/lanes`。工作目录不再参与解析：在一个项目里加的
任务，从任何别的项目都看得见。

```
_todo/
├── todo.md              生成的队列（源自 tasks/）
├── tasks.md             生成的索引（源自 tasks/）
├── tasks/<slug>.md      一个任务：目标、子项、验收、进度、阻塞、相关文件
├── archived/            结案记录，含签收原话
├── schedule.md          课程与会议；不是任务，没有状态
├── profile.md           目标与权重、评分系数、行为开关、颜色覆盖
├── materials/           按日期归集的资料引用，一天一个文件
└── context/             now.md（当前目标）与 log.md（追加式流水）
```

状态只有 `todo`、`doing`、`blocked`、`review`。没有 `done`：`review` 表示做完了在等负责人，结案必须
同时带 `evidence` 与负责人本人的 `signoff`。只有正式完成才会解锁依赖它的任务，`review` 不算。

脚手架有中英两种写法。`todo_init` 与 `todo_add` 接受可选的 `language`，插件此后按所选形式写入，两种
写法都能读回来。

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

`$LANES_ROOT` 可以覆盖默认位置，未设 `DSH_HOME` 时用 `~/.dsh/lanes`。行为开关（是否注入提示词段落、
是否附快照、是否展示到期提醒、提醒向前看几天）写在 `_todo/profile.md` 里，也可以在面板的设置页改。
它们在拼提示词时被读取，所以保存后从下一轮对话生效，不用重启。面板里每个任务/日程/四象限的颜色也能在
设置页的「外观」里改，默认跟随宿主主题，可覆盖成主题色或自定义 hex，写进 `profile.md` 的 `## Colors`。

## 文档

| | |
|---|---|
| [工具](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/tools.md) | 19 个 `todo_*` 工具、账本格式、以及 `lanes-context` 命令行 |
| [面板](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/panel.md) | 三个视图、任务看板、浮动窗口、宿主路由 |
| [上下文](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/context.md) | 注入的快照里有什么、留存怎么工作、依赖模型 |
| [开发](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/development.md) | 仓库结构、测试、发布检查、从 `dsh-rails` 升级 |

## 验证

无依赖、无构建步骤；测试都是普通 `node` 脚本，不需要 DSH 就能跑。

```powershell
npm test                 # 等同于 node test/all.mjs，逐个跑 test/*.mjs
node test/smoke.mjs      # 只跑一个
node bin/lanes-context.mjs --action overview   # 只读 CLI 冒烟
npm run preflight        # 发布闸门：版本、changelog、元数据、无本机路径、工作区干净
```

`npm publish` 会先跑 `prepublishOnly`（`npm test && npm run preflight`）：版本没对上、CHANGELOG 缺条目、
混进本机绝对路径、或工作区没提交，都会直接拦住发布，而不是带病上线。测试只写 `$LANES_ROOT` 指向的
临时账本，绝不碰全局账本。

## 卸载

```powershell
plugin_manager remove_bundle --target dsh-lanes
```

插件只删自己的注册。`_todo/` 目录（含 `context/`）原样保留。

## 许可

MIT。脱胎于 [dsh-todo-ledger](https://github.com/haruri03/dsh-todo-ledger)，其声明保留在
[LICENSE](LICENSE) 中。
