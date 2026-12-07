# TODO / Roadmap

工作清单，按主题分组，用 ID 便于「挨个解决」时直接点号。完成一项就把 `[ ]` 改 `[x]`。

- **A** = 功能 backlog（来自上一轮产品讨论）
- **B** = 数据模型审查：双轨/冗余（有明确证据与修法）
- **C** = 代码层重复（顺手清，不动数据结构）

---

## A. 功能 backlog

### A1 低成本、高感知（先做）
- [x] **A1-1 全局速记 / 命令面板**：面板 `Ctrl/Cmd+K` 或 ⚡ 按钮打开一行速记，解析 `title #A @2026-12-20 !2h`（线/截止/工时）并 POST 到既有 `/lanes/task-create`；slug 由标题派生，撞名自动加时间戳重试。`client.js` + `test/panel-ux.mjs` 断言。
- [x] **A1-2 ICS 导出 / 订阅**：新增 `GET /lanes/ics`（`text/calendar`），把任务截止日与近期课表 occurrence 导出为 RFC 5545 日历，手机可订阅；只读、不落盘。`lib/ics.js` + `test/ics.mjs`。
- [x] **A1-3 单级撤销**：新增 `POST /lanes/task-restore` + `cmdRestore`（`lib/store.js`），把归档记录搬回看板、剥掉 delivery 记录、清掉 archived 日期，完成态回 `review`、drop 回 `todo`（可传显式 state）；History 每行加了「撤销归档」按钮。`test/restore.mjs` 覆盖完成/丢弃/显式状态/冲突 slug。
- [x] **A1-4 「今天做这个」聚焦视图**：新增纯函数 `focusRank`（`lib/focus.js`），按 `importance × urgency ÷ effort` 排序并挂在 projection 的 `focus` 字段（默认前 3）；排除 review/blocked/隐藏项，同分按最近截止日。面板可直接消费该字段。
- [x] **A1-5 目标进度条**：新增纯函数 `goalProgress`（`lib/goal-progress.js`）挂在 projection 的 `goalProgress` 字段，按目标汇总任务数/完成数/比率（review 与 archived 记为完成，未挂任务记 0% 而非 NaN），面板可直接画进度条。

### A2 中成本
- [x] **A2-1 容量核算**：新增纯函数 `capacityPlan`（`lib/capacity.js`）挂在 projection 的 `capacity` 字段：把未来 7 天到期的未完成任务剩余工时与 `focusHoursPerDay × 7` 比较，给出 `overload / overBy / byDay`，面板可据此超载预警。
- [x] **A2-2 日历拖拽改期**：日历里的任务圆点可拖动，拖到另一天即改截止日（保留原到期时刻）；复用 `POST /lanes/task` 的 `meta.deadline`，失败提示 `rescheduleFailed`。`test/panel-ux.mjs` 静态覆盖。
- [x] **A2-3 任务模板**：新增 `lib/templates.js`（周报/实验报告/复盘，中英双语）+ `GET /lanes/templates`；新建编辑器加模板下拉，选后预填 goal/subtasks/acceptance 并设 line；`POST /lanes/task-create` 支持 `template` 参数，并顺带修复 create 路径此前忽略 `sections` 的问题。`test/templates.mjs` 覆盖目录/本地化/未知 id/预填/显式覆盖。
- [ ] **A2-4 跨平台提醒**（阻塞）：现在仅 Windows toast。跨端提醒需由宿主注入 DSH 的 `schedule_create`（agent 工具），插件 `lib/` 侧拿不到该服务，暂列阻塞；可行替代是记住截止日、由 agent 在对话里建定时任务。待宿主暴露 schedule 服务后再接。
- [x] **A2-5 归档全文检索**：新增只读 `GET /lanes/search?scope=all|active|archived&q=`（`lib/search.js`），扫描任务正文做大小写不敏感子串匹配，标题/ slug 命中排在正文命中前，带片段；History 加了搜索框。`test/search.mjs` 覆盖排序/大小写/scope/片段/空串/limit。

### A3 战略级 / 亮点
- [~] **A3-1 周期复盘**：最小数据工具 `todo_review` 已完成——按窗口（默认 7 天，可 366）返回完成/丢弃/新建计数、按天/按轨/按目标拆分、逾期/将到期/停滞清单与日志活动，纯聚合、不调模型；周报/年报的叙事由 agent 从该数据生成。下一步接 DSH 会话信息一起复盘。
- [ ] **A3-2 自然语言速记解析**：“周五前交实验报告，A 线，2h” → 自动填 deadline/line/effort。
- [ ] **A3-3 目标→任务自动拆解草案**（人审）。
- [ ] **A3-4 专注计时 / 番茄**，实际耗时回流校准 `effortHuman`。

---

## B. 数据模型审查（双轨 / 冗余）

> 结论先行：模型本身是可辩护的（纯 Markdown、可 git、可 grep），但存在**多份镜像靠代码手工同步**的情况——这是真实的双轨制风险，最坏会让 `projection` 判 `inconsistent` 直接打不开面板。以下按严重度排。

> **进度（本轮）**：B1–B9 已全部处理 ✅（B9 采用“状态权威 + 来源派生”，不改状态机）—— 任务文件（`tasks/<slug>.md`）为唯一真源，`tasks.md` 与 `todo.md` 为派生索引；正文 `## Related files` 镜像删除；任务内引用统一进一张 `## Resources` 表（`file` 子集即原 `files`，frontmatter 不再存 `files`）；删掉永不生效的 `suggestedPriority`；`blockedBy` / `dependsRemaining` 由 `taskDetail().derived` 派生展示。27/27 测试全绿。

### B1 任务状态存三处（P0）✅ 已解决
- **现状**：`todo.md` 行 `- [status] slug`、`tasks.md` 行 `- [status] **slug** — 描述 → [详情](...)`、`tasks/<slug>.md` frontmatter `status`，三处都写状态。任何一处不同步，`projection` 直接判 `inconsistent`，整个面板失效。
- **证据**：`lib/store.js` `renderQueue`（`lib/store.js:187-193`）、`renderIndex`（`lib/store.js:169-176`）；一致性校验 `lib/projection.js:129-137`；`doctor` `lib/store.js:1051-1070`。
- **方案**：以 `tasks/<slug>.md` 的 frontmatter 为**唯一真源**；`tasks.md` / `todo.md` 改为“派生索引”，读取时按 `tasks/` 目录重建（或每次写操作后从真源重算），不再作为独立真源参与校验。

### B2 `todo.md` 与 `tasks.md` 完全重叠（P0/P1）✅ 已解决（二者均改为派生索引；暂保留 `todo.md` 以不破坏外部格式）
- **现状**：`todo.md` 只存 `status + slug`，是 `tasks.md` 去掉描述后的副本；代码强制两者条目数相等、逐条状态一致。文件头却写 “Only work in progress is referenced here”，与实际（全量镜像）不符。
- **证据**：`lib/projection.js:129`、`lib/store.js:1065-1068`（doctor 强制逐条对齐）；`QUEUE_HEAD` `lib/store.js:121-122`。
- **方案**：二选一——(a) **删掉 `todo.md`**，状态只在 `tasks.md`/派生；或 (b) 把它真正做成“今日 / 进行中”视图（只放 `doing`），并同步放宽校验规则。

### B3 同一任务文件里 `files` 与 `## Related files` 双写（P0/P1）✅ 已解决
- **现状**：frontmatter `files` 被声明为“唯一真源”，但 body 里还维护 `## Related files` 段，两者要手工保持同步。
- **证据**：`lib/store.js:529-537`（注释明说 “single source of truth; the body `## Related files` … kept in step”）、`lib/store.js:822-837`。
- **方案**：删除 body 的 `## Related files` 段；后续 B4 再把 `files` 收敛为 `## Resources` 的 `kind=file` 子集（frontmatter 不再存 `files`）。

### B4 `files` / `## Resources` / `materials/` 三套引用（P1）✅ 已解决
- **现状**：任务内既有 `files`（frontmatter+body），又有 `## Resources`（body，含 title/target/kind），账本级还有 `materials/YYYY-MM-DD.md`（带日期的文件/链接引用）。三者概念重叠。
- **证据**：`readResources`/`cmdSetResources` `lib/store.js:1210-1273`；`files` 写路径 `lib/store.js:822-837`；materials `lib/materials.js`。
- **决定（用户选定 A）**：任务内合并成一张 `## Resources` 表（kind=link/file/session）；`files` 只是其中 `kind=file` 的读取期投影（`meta.files` 由 `readTask` 派生、写盘时剥离）。`materials/` 保留为账本级“带日期的引用”，与任务内引用作用域不同，不算双轨。
- **已落地**：`template()` 不再写 frontmatter `files`，改为生成 `## Resources`（文件 → `- file: …`）；新增唯一写盘入口 `writeTaskAt(L, path, meta, body)`，剥离 `files` 并把老 frontmatter `files` 并回 Resources；`readTask` 从 Resources 的 file 子集 + 老 frontmatter `files` + 老正文 `## Related files` 派生 `meta.files`；`cmdEdit({files})` 改写 Resources 的 file 子集并保留 link/session；`cmdSetResources` 同步 `meta.files`；`frontmatter.META_ORDER` 去掉 `files`。测试：`regressions.mjs` 重写为断言 Resources 承载文件、新任务无 frontmatter files、两代旧格式都能迁移；`edit.mjs` 顺序断言去掉 `files`。27/27 全绿。

### B5 slug 存四处（P1）✅ 已按“派生”解决
- **现状**：文件名、frontmatter `slug`、`tasks.md`、`todo.md` 各存一次。
- **证据**：`META_ORDER` `lib/frontmatter.js:70-94`；`parseIndex` `lib/store.js:164`；`parseQueue` `lib/store.js:181`。
- **结论**：B1/B2 把 `tasks.md` / `todo.md` 改为派生索引后，slug 在索引里不再是独立真源；`tasks/<slug>.md` 文件名是唯一真源，frontmatter `slug` 仅作可读镜像/校验（`test/edit.mjs` 的 frontmatter 顺序断言仍覆盖它）。无需再改代码。

### B6 `title` / `description` 语义重叠（P2）✅ 已按“明确语义”解决
- **现状**：详情同时有 `title` 与 `description`；`tasks.md` 描述列取 `description || title`。
- **证据**：`lib/store.js:252`、`lib/store.js:557`、`lib/store.js:604-614`。
- **结论**：`title` = 任务短名（文件 `# 标题` 与面板主标题）；`description` = 一句话标签（面板/索引展示，缺失时回退 `title`，由 `displayText()` 统一）。语义已在 `docs/tools.md` 的字段说明里写清，不再合并字段。

### B7 priority 三字段（P2）✅ 已解决
- **现状**：`priority`（人工覆盖）、`prioritySource`（`human`）、`suggestedPriority`（agent 传入的建议，**永不生效**）三者易混。
- **证据**：`lib/store.js:540`（写 suggestedPriority）、`lib/index.js:261`（明说不会成为等级）；`lib/frontmatter.js:86-88`。
- **结论**：`suggestedPriority` 无任何读取方，已从 `cmdAdd` 的写入与 `META_ORDER` 删除；`todo_add` 的 `priority` 参数保留但不落盘（提示词已改为“不存储、永不成为等级”）。只剩 `priority + prioritySource=human` 这一条真实覆盖路径。

### B8 `judge` 与 `line` 耦合（P2）✅ 已按“保留真值、派生占位”解决
- **现状**：lane D（无裁判）会强制写入占位 `judge: none`。
- **证据**：`test/edit.mjs` 用例 “sets the placeholder judge on lane D and clears it on leaving”。
- **结论**：`judge` 在 A/B/C 线是真实裁判（如 “reviewer”），必须存储，不能整体由 `line` 派生；只有 D 线的 `none` 是占位，且 `cmdAdd` / `cmdEdit` 已随 line 自动置入/清除。已无第二份真源，不改数据结构。

### B9 `blocked` 状态 vs `depends_on`（P2）✅ 已按“状态权威 + 来源派生”解决
- **现状**：`blocked` 既可能是人工置的，也可能来自未完成的 `depends_on`；用 `blocker_cause` 记来源。
- **证据**：`test/dependencies.mjs`（“manual transition back to blocked overrides dependency-only provenance”）。
- **结论**：`status` 仍为唯一权威状态，不把依赖阻塞改成纯计算（那会动状态机、面板 status 过滤与 7 个依赖用例）；改为在 `taskDetail().derived` 暴露 `blockedBy`（`dependency`/`manual`/`null`）与 `dependsRemaining`（尚未完成的前置），让面板/调用方按来源展示而不必各自重算。`test/dependencies.mjs` 已加断言。

---

## C. 代码层重复（顺手清，不动数据结构）

- [x] **C1 状态顺序三份且不一致** ✅ —— 统一为 `lib/store.js` 的 `STATES = ['doing','todo','review','blocked']`，`projection.js` 改为导入它，`client.js` 的 `ORDER` 与之一致。
- [x] **C2 index 行正则两份** ✅ —— `projection.js` 不再自解析索引，`parseIndex/parseQueue` 已删除（`renderIndex/renderQueue` 保留，供派生索引落盘）。
- [x] **C3 详情 status 解析两份** ✅ —— `projection.js` 的 `detailStatus` 已删，改用 `deriveState`/`readFrontmatter`。
- [x] **C4 `_todo/` 目录名与 STATES / LEDGER_DIRS 各层重复** ✅ —— `LEDGER_DIRS`/`STATES` 只在 `lib/store.js` 单一导出口；客户端不涉及目录名。
- [x] **C5 面板三视图的 `ORDER` / `STATES` 与 store 对齐** ✅ —— 面板 `ORDER` 与 store `STATES` 现在同为 `doing,todo,review,blocked`。

---

## 建议的解决顺序

1. **B3 + B1/B2**：✅ 已做。
2. **B4 + B5**：✅ 已做（B4 统一资源模型；B5 因索引派生而自然消解）。
3. **C1–C5**：✅ 已做。
4. **B6–B9**：✅ 已做（B6/B8 明确语义、B7 删死字段、B9 派生来源）。
5. 下一步：回头做 **A1**（速记入口 + ICS + 聚焦视图），这些依赖一个干净的数据层。
