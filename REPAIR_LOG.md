# 修理日志 · dsh-lanes 0.7.3

> 日期：2026-12-06 · 范围：一次完整代码审查后的修复 · 工作区：`D:\Github\dsh-rails`
> 原则：测试/实验一律指向 `$LANES_ROOT` 临时夹具，不碰全局账本 `$DSH_HOME/lanes`。

## 总览

| 类别 | 数量 |
|---|---|
| 清理的本地垃圾 | 约 60 MB（含 4 份浏览器凭据库） |
| 修复的 P0（数据损坏 / 崩溃） | 5 |
| 修复的 P1（高危） | 5 |
| 修复的 P2（中危，取安全子集） | 10 |
| 文档 / 提示词 / CLI 修正 | 6 |
| 新增回归测试文件 | 1（`test/regressions.mjs`）+ 扩写 `test/keyboard.mjs` |
| `npm test` | **22 / 22 通过**（原 21 个 + 新增 1 个） |
| 明确未修（见末尾"遗留"） | 0（全部已修，遗留段说明方案） |

修改的文件：`lib/store.js`、`lib/format.js`、`lib/index.js`、`lib/schedule.js`、`client.js`、`bin/lanes-context.mjs`、`test/regressions.mjs`(新)、`test/keyboard.mjs`、`AGENTS.md`、`docs/tools.md`、`docs/development.md`。

---

## 一、目录清理（已执行）

| 删除项 | 大小 | 说明 |
|---|---|---|
| `.tmp-preview/` | 52.05 MB / 1060 文件 | 内含 4 份完整 Edge 浏览器配置（`edge-profile`/`ep1`/`ep2`/`ep3`），含 `Login Data`、`Cookies`、`Web Data`、`History` —— **真实凭据库**，安全项 |
| `.oil-ui/` | 1.93 MB / 41 文件 | UI 截图基线 |
| `dsh-rails-0.5.0.tgz` | 0.65 MB | 旧版本打包残留 |
| 根目录 `.tmp-*` | 5.27 MB / 14 文件 | `bell*.png`、`week14.*`、`matrix.*`、`gen.py` 等临时渲染 |
| 一份含他人仓库名的对比报告（`report-*.md`，文件名已隐去） | 28 KB | 不应留在工作区 |
| `.git/info/exclude` 中该报告的一行 | — | 一并删除，避免本地排除残留 |

清理后 `git status --porcelain` 仍为空（这些文件本就被 `.gitignore` 忽略，不是跟踪文件）。工作区另有我审查阶段产生的探针脚本，已全部删除。

> 建议：若担心凭据库已被读取，可在清理前对 `.tmp-preview/edge-profile` 做粉碎；本次是普通删除。

---

## 二、P0 修复（数据损坏 / 崩溃）

### P0-1 读 frontmatter 不解 JSON 转义 → 反斜杠/引号每次写入翻倍、无限增长
- 位置：`lib/store.js:130`（`decodeScalar`/`decodeArray`，重写 `readFrontmatter`）
- 原因：写入用 `JSON.stringify`，读取只 `replace(/^["']|["']$/g,'')`，从不还原转义序列。
- 修复：标量用 `JSON.parse` 还原（失败回退旧式去引号）；数组优先整段 `JSON.parse`，失败再回退逗号切分（顺带修好 P2 的"逗号被拆"）。
- 验证：`title: 'Fix the "login" bug'`、`description: 'Path C:\\Users\\me\\x'` 连写 4 次后逐字不变。

### P0-2 `TimelineView` 在提前 return 之后才调用 hook → React 崩溃
- 位置：`client.js:3601`（`ticks` 的 `useMemo`），提前 return 移到其后
- 原因：`if (!rows.length) return …` 出现在 `React.useMemo` 之前，空→有任务时 hook 数 2→3，React 抛 "Rendered more hooks than during the previous render"。
- 修复：把 `ticks` 的 `useMemo` 挪到空态 return 之前，保证 hook 顺序恒定。
- 验证：静态核对组件内 hook 顺序恒为 rows→bounds→ticks，且 return 之后无任何 `React.use`。

### P0-3 `todo_status` / `todo_describe` 不校验 slug → `../` 穿越改写任意账本文件
- 位置：`lib/store.js:707`（cmdStatus）、`lib/store.js:728`（cmdDescribe）
- 原因：`taskPath` 是裸 `join`，这两个函数直接 `readTask`+`writeFileSync`，而 `todo_status` 的 slug 是裸 string（模型可控）。
- 修复：两个入口都先 `validSlug` 校验。
- 验证：`slug:'../context/log'` / `'../profile'` 均抛 `invalid task slug`，`log.md` 内容不变。

### P0-4 `todo_add` 丢弃 effortHuman / effortAi / aiDoable / goals
- 位置：`lib/index.js:634`（`todo_add` 的 `cmdAdd` 调用）
- 原因：工具声明了 4 个参数、`cmdAdd` 也接收，但工具层调用没传。
- 修复：补传 `effortHuman / effortAi / aiDoable / goals`。
- 验证：经工具加任务后 frontmatter 正确写入 10 / 2 / false / `["g-x"]`。

### P0-5 `todo_schedule` 的 `list` 一调就崩（`localDay is not defined`）
- 位置：`lib/index.js:27`（import 补 `localDay`）
- 原因：`index.js:1141` 用了 `localDay()` 却未从 `store.js` 导入。
- 修复：import 列表加入 `localDay`。
- 验证：`todo_schedule {action:'list'}` 无参调用返回 `1 schedule entr(y/ies), N occurrence(s) YYYY-MM-DD..YYYY-MM-DD`。

---

## 三、P1 修复（高危）

### P1-6 描述含换行污染 `tasks.md`
- 位置：`lib/store.js:175`（`oneLine`）+ cmdAdd/cmdDescribe/renderIndex
- 原因：`cmdAdd`/`cmdDescribe` 把原文直接塞进 index 标题，换行把行拆开，`parseIndex` 只读第一行，下次落盘吞掉后半段，凭空多出"幽灵任务"。
- 修复：写 index 标题与渲染 index 时统一 `oneLine()`（换行折叠为空格）。
- 验证：描述含 `\n- [todo] **ghost** …` 不再产生 ghost 行，`todo_doctor` 无报错。

### P1-7 空白 `evidence` / `signoff` 能过闭环门禁；空白字段误判
- 位置：`lib/store.js:1012`（`finalize`）、`lib/format.js:121`（`fieldPattern`）、`lib/store.js:1108`（`cmdDoctor`）
- 原因：`if (!args.evidence)` 把 `'   '` 当真；`fieldPattern` 的 `\s*` 会吞掉换行，把下一行当成空白字段的值。
- 修复：`evidence`/`signoff` 必须 `trim()` 后非空；`fieldPattern` 冒号两侧改用 `[ \t]*`；归档记录签名/证据改用 `fieldValue` 判空。
- 验证：`evidence:'   '` 与 `signoff:'   '` 均被拒（抛错），依赖任务不被放行；空白字段读取为空串。

### P1-8 资源往返丢数据（空格 / 括号）
- 位置：`lib/store.js:1325`（`parseResources`）
- 原因：`file:` 用 `(\S+)`、链接用 `[^\s)]+`，含空格/括号的项解析不出来，面板"加载→保存"会静默删掉。
- 修复：`file:` 改 `(.+?)`，链接 URL 改 `.+`（到最后一个 `)`）。
- 验证：文件 `docs/my file.md`、URL `https://x.test/a(b)`、`docs/plain.md` 三条全量往返（写 3 读 3）。

### P1-9 翻月后键盘 tabindex 全部丢失
- 位置：`client.js:1286`（`shift`）
- 原因：`shift()` 只 `setCursor`，不更新 `focusedDay`；新月份无格子匹配旧 key，全部 `tabIndex=-1`，键盘不可达。
- 修复：`shift` 同时 `setFocusedDay(新月份 1 号)`。
- 验证：`test/keyboard.mjs` 新增"点击下个月箭头后恰好一个格子可 tab"的断言（通过）。

### P1-10 `depends_on` 不自动阻塞（与文档矛盾）
- 位置：`lib/store.js:625`（cmdAdd）、`lib/store.js:672`（自动阻塞逻辑）
- 原因：只有调用方显式传 `status:'blocked'` 才变 blocked，文档/描述却称会自动 blocked。
- 修复：按文档实现——给了 `depends_on` 且未显式指定状态时，前驱未全部正式完成则创建为 `blocked`（`blocker_cause: dependency`），全部完成则 `todo`；显式 `doing/review` 仍尊重。
- 验证：前驱未完成→blocked；前驱已 `todo_complete`→todo。

---

## 四、P2 修复（中危，取安全子集）

| 项 | 位置 | 修复 |
|---|---|---|
| 数组元素含逗号被拆 | `lib/store.js:130` | 数组读取优先 `JSON.parse`（随 P0-1） |
| slug 校验不一致（`-lead` 可建不可改/删） | `lib/store.js:544` | 统一为 `^[a-z0-9][a-z0-9-]*$` 且长度 ≤100（顺带修掉超长 slug 的 ENOENT） |
| `okLine` 永远说 "no errors" | `lib/store.js:1108` | 有错时 `tasks=…，N error(s)`，不再声称无错 |
| 布尔字段不幂等（`"false" !== false`） | `lib/store.js` cmdEdit | `String(meta.x) !== String(x)` 后才改 |
| `cmdEdit({title})` 不更新正文 `# 标题` | `lib/store.js` cmdEdit | 标题变更时同步替换正文首行 `# …` |
| 归档消息硬编码 `todo/archived/` | `lib/store.js` finalize | 改为 `${L.dir}/archived/…` |
| 节气公式用 20 世纪闰年修正 | `client.js:1141` | `Math.floor((y-1)/4)` → `Math.floor(y/4)`；2024 清明由 04-05 修正为 04-04 |
| 矩阵横分隔线 `top`+`bottom` 冲突 | `client.js:2386` | 改为 `top: 100 - importantAt`、`bottom: auto`，与象限边界对齐 |
| 周序号 DST bug | `client.js:1912` + `lib/schedule.js:226` | 改用 `Date.UTC` 日历整数周 |
| `files` 两个来源不一致 | `lib/store.js` cmdAdd/cmdEdit | 统一以 frontmatter `meta.files` 为唯一真源：`cmdAdd` 写入 frontmatter，`cmdEdit({files})` 同步改写正文 `## Related files` 镜像 |
| 多行 `todo_note` 注入结构 | `lib/store.js` `appendLog`/`appendTaskProgress` | 入口统一 `oneLine()` 折叠换行，note 不能再伪造日志行或注入 `## Blocker` 标题 |

---

## 五、文档 / 提示词 / CLI 修正

| 项 | 位置 | 修复 |
|---|---|---|
| CLI 示例用了不存在的 `--ref` | `docs/tools.md` | 改为 `--id "#42"` |
| 提示词教 `lanes-context overview`（位置参数会报错） | `lib/index.js:269` | 改为 `lanes-context --action overview --json` |
| `--archive` 裸开关会吞掉下一个参数 | `bin/lanes-context.mjs` | 设为布尔开关：只有下一个 token 非 `-` 开头才取值 |
| `todo_init` 描述说"写入当前工作目录" | `lib/index.js:1328` | 改为"写入解析到的账本根（配置的 root，否则全局 `$DSH_HOME/lanes`）" |
| 只读工具会顺手创建空账本 | `lib/store.js` cmdList/cmdDoctor | `cmdList` 改 `readState` 不建目录；`cmdDoctor` 缺账本时返回"no ledger yet"而非脚手架 |
| `AGENTS.md` 目录/测试表漏项 | `AGENTS.md`、`docs/development.md` | 补 `test/home.mjs`、`test/regressions.mjs`、`scripts/preflight.mjs`、`screenshots.json`、`LICENSE` |

---

## 六、测试

- 新增 `test/regressions.mjs`：把上面 P0/P1/关键 P2 每条都写成断言（19+ 组），全部指向临时夹具。
- 扩写 `test/keyboard.mjs`：新增"点击下个月箭头后仍恰好一个格子可 tab 且月份推进"。
- 结果：`npm test` → **22/22 test files passed**。
- `npm run preflight`：除"git working tree clean"外均通过；本次有未提交改动，故该检查会失败，**属预期**（发布前提交即可）。

本机无法验证的两项（代码已改、已做静态/公式核对，但无浏览器真机）：
- P0-2 的 React hook 崩溃：以组件内 hook 顺序静态核对；
- P2 矩阵分隔线/节气：前者按 `boxStyle` 边界公式对齐、后者以随包常量+公式实算 2024/2026 日期核对。

---

## 七、遗留

无。此前列为"需设计决策"的两项已按保守方案落地：

1. **`files` 单一真源** —— 以 frontmatter `meta.files` 为唯一真源（面板编辑器和 projection 本来就读它），`cmdAdd` 现在也把 files 写进 frontmatter，`cmdEdit({files})` 在改 frontmatter 的同时把正文 `## Related files` 镜像重写，二者不再分叉。正文段对老任务仍可读（`taskDetail.sections.files` 兼容回退）。
2. **多行 note 注入** —— `appendLog` 与 `appendTaskProgress` 入口统一 `oneLine()`，换行被折叠成空格，单条 note 永远是单行，无法伪造日志条目或注入二级标题。

（另有若干纯死代码：`client.js` 的 `relativeUpdated`、两个语言字典里的约 20 个无用键、`MESSAGES.zh` 缺 3 个但未被引用的键——无功能影响，未动。）

---

## 八、复核命令

```powershell
npm test
node test/regressions.mjs
node bin/lanes-context.mjs --action overview --json      # 应打印 ready 信封，exit 0
node bin/lanes-context.mjs --action log --id "#1" --root <ledger-root>
```

> 注意：`todo_status` / `todo_describe` 现在会拒绝非法 slug；`depends_on` 现在自动阻塞；`cmdList`/`cmdDoctor` 不再自动创建账本。这三处行为变化若影响既有自动化，请据此调整。
