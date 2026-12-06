# TODO — 产品化差距（user-experience gaps）

记录一次"以使用者角度"的体验审查结论。它是**待办清单，不是已完成记录**；每改完一项把
`- [ ]` 勾成 `- [x]`，并在项末补 `FIXED: <commit/简述>`。工程层面的重构路线见
[`docs/architecture.md`](docs/architecture.md)，本文件只记"产品还不完整在哪"。

审查对象：`dsh-lanes@0.7.3` 工作树（2026-12-06）。结论：**作为"给模型用的账本后端"已经完整；
作为"给人用的产品"差最后一公里**。证据均指向当前代码行号。

---

## P0 — 决定"留不留"的墙

### - [x] G1 首次上手是死路（无空态引导、面板内不能建账本）
FIXED: 面板 absent 态新增「创建账本」按钮 → `POST /lanes/init`（`lib/bridge.js` `initBody` /
`createInitHandler`，`lib/index.js` 挂载）；`client.js` 空态引导文案 + 按钮。测试 `test/route.mjs`、
`test/panel-ux.mjs`。
- 现状：账本不存在时，面板只显示一行字 *"账本目录里还没有 `_todo/` 或 `todo/`"*
  （`client.js:42`、`client.js:3881`），没有按钮、没有引导。
- 现状：建账本只能由模型调 `todo_init` 工具；面板路由只有 projection/complete/profile/task/
  task-create 五个，**没有 init 端点**。
- 影响：新用户装机后第一分钟就卡住。
- 验收：空账本态出现「创建账本」按钮 → 调 `/lanes/init` → 建好空账本并刷新；同时给一句上手提示。

### - [x] G2 全局账本没有搜索 / 筛选 / 标签
FIXED: board 与 matrix 视图新增搜索框（标题/slug/描述/目标子串）+ 状态筛选 chip；`client.js` 的
`filteredTasks` 客户端过滤，空结果有 `noMatch` 文案。测试 `test/panel-ux.mjs`。
- 现状：`client.js` 全文无 search 输入框；"All"页只按 doing/todo/review/blocked 四状态分组
  （`client.js:12` `ORDER`）；无排序、无标签、无批量。
- 影响：任务是全局跨项目的，几十条以后只能靠眼睛在日历/矩阵里找。
- 验收：面板 toolbar 有搜索框（按标题/slug/目标/描述子串）+ 状态筛选；空结果有专门文案。

---

## P1 — 数据安全与"找回"

### - [x] G3 已完成 / 已归档在面板里看不见
FIXED: 工具栏时钟打开只读 History（`GET /lanes/archive`），列出归档记录并可展开 outcome/evidence/
signoff/leftover；`store.listArchived`/`readArchived` + `bridge.archiveBody`/`createArchiveHandler` +
`client.js` `ArchiveView`。测试 `test/export.mjs`。
- 现状：`ORDER` 只有四个活跃态（`client.js:12`）；空态明说"已归档任务不在此显示"
  （`client.js:289`）；归档记录只能靠 CLI `--archive` 逐条查。
- 验收：面板有"历史/已归档"入口，可列出 archived 记录并打开查看。

### - [x] G4 删除无二次确认、无撤销
FIXED: 面板不再硬删；任务板新增「丢弃」→ 二次确认 → `POST /lanes/task-drop` 软归档到 `archived/`
（`cmdAcceptDrop`），可在 History 找回。测试 `test/export.mjs`（drop 可恢复）。
- 现状：`client.js` 里 0 个 `confirm()`；任务编辑器删除（`editorRemove`，`client.js:3503`）点击即硬删文件。
- 验收：删除前二次确认；或删除后提供撤销窗口（软删 → archived）。

### - [x] G5 没有导出 / 备份 / 迁移
FIXED: 设置「数据」标签新增「导出 JSON」（`GET /lanes/export`，整本账本一个 JSON bundle 下载）与
「立即备份」（`POST /lanes/backup`，写 `context/backups/ledger-*.json`）；无依赖。测试 `test/export.mjs`。
- 现状：设置页"数据"标签只有「账本目录路径 + 重新读取」（`client.js:2845`）；无导出/备份/导入。
- 影响：数据只有本机一个 `$DSH_HOME/lanes`，换机/清缓存/误删无逃生舱。
- 验收：设置页提供「导出」（下载 zip 或复制到指定目录）；至少能一键备份。

---

## P2 — 让"待办"真的像待办

### - [x] G6 提醒只在对话里存在
FIXED: 宿主层小时级定时器（+ 启动约 20s 后一次）读取全局账本，挑出 `alarmDays` 内（含逾期）且当天
同倒计时未提醒的任务，经 `powershell.exe` WinRT 发 Windows toast；状态记于 `context/reminders.json`，
每任务每天一次、每轮最多 5 条、30 天清理；`LANES_REMINDERS=off` 关闭。模块 `lib/reminders.js` +
`lib/notify-win.js`，测试 `test/reminders.mjs`。
- 现状：到期提醒只在注入的提示词快照里；开关 `injectPrompt` 一关就没了（`client.js:217`）；无系统通知/推送。
- 验收：提供"离开会话也能提示"的通道（至少面板内红点/角标，理想是系统通知）。

### - [x] G7 任务不支持重复 / 习惯
FIXED: 任务 frontmatter 新增 `repeat`（daily/weekly/monthly），`todo_add`/`todo_edit`/编辑器可设；完成时
`spawnNextRepeat()`（`lib/store.js`）按规则算下次 `deadline` 并用 `cmdAdd` 生成 `<slug>-<日期>` 新实例（月度夹到月末）；
drop 不再续；老账本无该字段照常可读。日期数学 `addRepeat()` 在 `lib/dates.js`，测试 `test/repeat.mjs`。
- 现状：`schedule` 有周重复（课程/会议），但任务模型没有"每周一重复"。
- 验收：任务可设重复规则，完成一次自动生成下一次。

### - [x] G8 用户看不到"模型这一轮到底看到了什么"
FIXED: 抽出 `sectionBody()`（`lib/index.js`），新增 `GET /lanes/section` 返回**同一函数**渲染的注入段落；
设置「行为」标签新增「生成预览」显示原文。测试 `test/route.mjs` 断言预览含 banner + `[Current todo snapshot]`。
- 现状：能开关"注入提示词/快照/提醒"（`client.js:217`），但无快照预览。
- 验收：设置页有"预览本轮快照"。

---

## P3 — 扩展面（可暂缓）

### - [ ] G9 CLI 只读
- 现状：`bin/lanes-context.mjs` 只有 `overview|tasks|task|checkpoint|logs|log`，不能增删改。
- 验收（可选）：`add`/`status`/`note` 子命令。

### - [ ] G10 单机 / 单用户
- 现状：`home.js` 的 globalRoot 指向本机 `$DSH_HOME/lanes`，无同步、无协作。
- 说明：对个人工具是合理取舍，记录在此不视为缺陷；若要做同步需单独立项。

---

## 执行顺序（本次先做）
1. G1（首启引导 + 面板内建账本）— 纯 UI + 一个新 route，不碰账本格式。
2. G2（搜索 + 筛选）— 纯 `client.js`，不碰账本格式。
两项都不动 Markdown 格式，风险最低，先落地。
