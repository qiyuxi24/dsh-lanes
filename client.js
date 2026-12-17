window.__ModuleLoader__.load({
  id: 'dsh-lanes',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // ===== § constants =========================================================
    // ids, route paths and the one refresh interval
    // =====================================================================

    const TYPE_ID = 'dsh-lanes:ledger';
    const KIND = 'lanes';
    const ROUTE = '/lanes/projection';
    const TASK_ROUTE = '/lanes/task';
    const CREATE_ROUTE = '/lanes/task-create';
    const COMPLETE_ROUTE = '/lanes/complete';
const ORDER = ['doing', 'todo', 'review', 'blocked'];
// The three views that share the search box and the status chips. `day` and
// `archive` are single-purpose surfaces: a filter on a day page would hide the
// very thing the page exists to show, and History is read-only.
const FILTERED_VIEWS = ['calendar', 'board', 'matrix'];
const VISIBLE_REFRESH_MS = 5000;

    // ===== § palette ===========================================================
    // the colour table; every role is a theme token unless profile.md overrides it
    // =====================================================================

    // ---------------------------------------------------------------------
    // Colour palette. Every task / schedule / matrix colour is looked up from
    // this one table instead of being hardcoded at each call site. The defaults
    // are DSH theme tokens so the panel follows light, dark and custom themes;
    // a profile may override any role under its `## Colors` section, and those
    // overrides arrive on the projection as a flat `{ 'lane.A': value }` map.
    // ---------------------------------------------------------------------
    const ACCENT = {
      accept: 'var(--dsw-alias-state-success-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
    };
    const DEFAULT_PALETTE = {
      status: {
        doing: 'var(--dsw-alias-state-business-primary)',
        todo: 'var(--dsw-alias-state-idle-primary)',
        review: 'var(--dsw-alias-state-warn-primary)',
        blocked: 'var(--dsw-alias-state-error-primary)',
      },
      lane: {
        graded: 'var(--dsw-alias-state-error-primary)',
        main: 'var(--dsw-alias-state-business-primary)',
        creative: 'var(--dsw-alias-state-done-primary)',
        explore: 'var(--dsw-alias-state-idle-primary)',
      },
      kind: {
        course: 'var(--dsw-alias-state-business-primary)',
        meeting: 'var(--dsw-alias-state-idle-primary)',
        exam: 'var(--dsw-alias-state-error-primary)',
        event: 'var(--dsw-alias-state-done-primary)',
        block: 'var(--dsw-alias-label-tertiary)',
      },
      quadrant: {
        q1: 'var(--dsw-alias-state-error-primary)',
        q2: 'var(--dsw-alias-state-business-primary)',
        q3: 'var(--dsw-alias-state-warn-primary, var(--dsw-alias-state-done-primary))',
        q4: 'var(--dsw-alias-label-tertiary)',
      },
    };
    // Human labels for the appearance list, grouped exactly like COLOR_ROLES.
    const COLOR_GROUPS = [
      ['status', 'colorGroupStatus', ['doing', 'todo', 'review', 'blocked']],
      ['lane', 'colorGroupLane', ['graded', 'main', 'creative', 'explore']],
      ['kind', 'colorGroupKind', ['course', 'meeting', 'exam', 'event', 'block']],
      ['quadrant', 'colorGroupQuadrant', ['q1', 'q2', 'q3', 'q4']],
    ];
    const COLOR_ROLE_LABEL = {
      status: { doing: 'doing', todo: 'todo', review: 'review', blocked: 'blocked' },
      lane: { graded: 'laneGraded', main: 'laneMain', creative: 'laneCreative', explore: 'laneExplore' },
      kind: { course: 'kindCourse', meeting: 'kindMeeting', exam: 'kindExam', event: 'kindEvent', block: 'kindBlock' },
      quadrant: { q1: 'matrixQ1', q2: 'matrixQ2', q3: 'matrixQ3', q4: 'matrixQ4' },
    };
    // Host theme tokens offered by the appearance dropdown. Any other value is a
    // freeform hex/colour kept as a "custom" override.
    const THEME_TOKENS = [
      'var(--dsw-alias-state-business-primary)',
      'var(--dsw-alias-state-error-primary)',
      'var(--dsw-alias-state-done-primary)',
      'var(--dsw-alias-state-warn-primary)',
      'var(--dsw-alias-state-idle-primary)',
      'var(--dsw-alias-state-success-primary)',
      'var(--dsw-alias-label-tertiary)',
    ];

    const clonePalette = () => ({
      status: { ...DEFAULT_PALETTE.status },
      lane: { ...DEFAULT_PALETTE.lane },
      kind: { ...DEFAULT_PALETTE.kind },
      quadrant: { ...DEFAULT_PALETTE.quadrant },
    });
    let PALETTE = clonePalette();
    let TONE = { ...PALETTE.status, ...ACCENT };
    let LANE_TONE = { ...PALETTE.lane };
    let KIND_TONE = { ...PALETTE.kind };
    let COURSE_PALETTE = [];
    let QUADRANT = {};
    // Rebuild every derived lookup the components read. Called once at load and
    // again whenever the projection carries new colour overrides.
    const refreshDerived = () => {
      TONE = { ...PALETTE.status, ...ACCENT };
      LANE_TONE = { ...PALETTE.lane };
      KIND_TONE = { ...PALETTE.kind };
      // Courses keep a stable accent picked by title hash; base the set on the
      // configurable roles so a custom colour propagates instead of hiding in a
      // second hardcoded list.
      COURSE_PALETTE = [PALETTE.kind.course, PALETTE.kind.event, PALETTE.kind.meeting, PALETTE.status.review, PALETTE.status.blocked];
      QUADRANT = {
        q1: { color: PALETTE.quadrant.q1, label: 'matrixQ1', hint: 'matrixQ1Hint' },
        q2: { color: PALETTE.quadrant.q2, label: 'matrixQ2', hint: 'matrixQ2Hint' },
        q3: { color: PALETTE.quadrant.q3, label: 'matrixQ3', hint: 'matrixQ3Hint' },
        q4: { color: PALETTE.quadrant.q4, label: 'matrixQ4', hint: 'matrixQ4Hint' },
      };
    };
    /** Apply a flat `{ 'group.role': value }` override map on top of the defaults. */
    function applyColors(overrides) {
      PALETTE = clonePalette();
      if (overrides && typeof overrides === 'object') {
        for (const key of Object.keys(overrides)) {
          const [group, role] = String(key).split('.');
          const value = overrides[key];
          if (PALETTE[group] && Object.prototype.hasOwnProperty.call(PALETTE[group], role) && typeof value === 'string' && value) {
            PALETTE[group][role] = value;
          }
        }
      }
      refreshDerived();
    }
    refreshDerived();
    // ===== § i18n ==============================================================
    // the message table and the locale bridge into the host
    // =====================================================================

    // Lane labels go through the locale table so an English host does not show
    // Chinese lane names (and a custom locale can rename the lanes).
    const LANE_LABEL_KEY = { graded: 'laneGraded', main: 'laneMain', creative: 'laneCreative', explore: 'laneExplore' };
    // The one-line box still types single letters (#A); map them back to lane ids.
    const LETTER_TO_LANE = { A: 'graded', B: 'main', C: 'creative', D: 'explore' };

    const LOCALE_NAMESPACE = 'lanes-panel';
    const MESSAGES = {
      zh: {
        title: '待办账本',
        description: '全局账本：进行中、待办、待复核、受阻',
        loading: '正在读取账本…',
        absent: '账本目录里还没有 _todo/ 或 todo/',
        inconsistent: '账本不一致：队列、索引与任务详情对不上',
        error: '读取账本失败',
        stale: '下面是上一次成功读取的结果，正在重试…',
        noSession: '选择一个会话后查看全局账本',
        unbound: '账本根尚未解析出来；会话加载后将自动重试',
        empty: '此账本没有已登记的未完成任务；已归档任务不在此显示',
        createLedger: '创建账本',
        createLedgerHint: '这台机器还没有账本。点下面按钮建立 _todo/ 目录，之后就能加任务了。',
        creatingLedger: '正在创建…',
        createLedgerFailed: '创建账本失败',
        searchPlaceholder: '搜索任务…',
        filterAll: '全部',
        noMatch: '没有匹配的任务',
        history: '历史',
        historyTitle: '已完成 / 已归档',
        historyEmpty: '归档里还没有记录',
        historyLoadFailed: '读取归档失败',
        historyOutcome: '结果',
        historyEvidence: '证据',
        historySignoff: '签核',
        historyLeftover: '遗留',
        archivedOn: '归档于',
        historyBack: '返回',
        historyRestore: '撤销归档（恢复到看板）',
        historyTrash: '已移除（可恢复）',
        historyRemovedOn: '移除于',
        historyTrashReason: '理由',
        historyTrashRestore: '恢复到看板',
        historySearch: '搜索归档正文…',
        historyRestored: '已恢复',
        historyRestoreFailed: '恢复失败',
        dropTask: '丢弃',
        dropReasonPlaceholder: '为什么丢弃？（会写进归档记录）',
        dropConfirm: '确认丢弃这个任务？它会进入归档，可在历史里找回。',
        dropCancel: '取消',
        dropConfirmBtn: '确认丢弃',
        dropFailed: '丢弃失败',
        exportData: '导出 JSON',
        exporting: '导出中…',
        exportFailed: '导出失败',
        backupNow: '立即备份',
        backingUp: '备份中…',
        backedUp: '已备份到',
        backupFailed: '备份失败',
        settingsPreview: '提示词预览',
        settingsPreviewHint: '显示本轮注入给模型的 lanes 段落（规则 + 当前快照），与真正注入的完全一致。',
        previewSnapshot: '生成预览',
        previewLoading: '生成中…',
        previewFailed: '生成失败',
        previewDisabled: '提示词注入已在“行为”里关闭；工具与面板仍可用。',
        refresh: '刷新',
        accept: '通过',
        accepting: '处理中…',
        acceptFailed: '接受失败',
        // A closure is the owner's words, so the panel asks for them instead of
        // writing a timestamp and calling it a signature.
        acceptTitle: '签收这个任务',
        acceptHint: '下面两段会原样写进归档记录，之后你和 agent 都会读到。',
        acceptEvidenceLabel: '你实际检查了什么',
        acceptEvidencePlaceholder: '例：跑了 npm test，63/63 通过；打开面板看了三个视图',
        acceptSignoffLabel: '你的签字',
        acceptSignoffPlaceholder: '用你自己的话说一句，例：行，可以了',
        acceptNeedsBoth: '证据和签字都要填，这是归档记录里唯一的真话。',
        acceptConfirm: '签收并归档',
        acceptCancel: '取消',
        // The four moves a task can make, named from the owner's side rather than
        // from the state machine's: "start / pause / finish" reads as something
        // you do to a task, where "todo / doing / review" is bookkeeping.
        taskStart: '开始',
        taskPause: '停止',
        taskResume: '继续',
        taskDone: '完成',
        taskReopen: '退回',
        taskActions: '任务操作',
        actionFailed: '操作失败',
        actionBusy: '处理中…',
        statusSet: '状态已更新',
        focusTitle: '接下来做这个',
        focusHint: '按 重要度 × 紧急度 ÷ 剩余工时 排序',
        capacityOver: '本周超载 {h} 小时',
        capacityLoad: '{days} 天内到期 {load}h / 可用 {available}h',
        boardReview: '待验收',
        boardReviewMissing: '还没有写待验收内容：owner 只能盲签。',
        goalProgressLabel: '完成 {done}/{total}',
        openTask: '打开',
        viewsLabel: '视图',
        lastLoaded: '{n} 秒前更新',
        lastLoadedNow: '刚刚更新',
        doing: '进行中',
        todo: '待办',
        review: '待复核',
        blocked: '受阻',
        launcher: 'Todo',
        launcherLabel: '打开待办账本浮窗',
        close: '关闭',
        move: '移动窗口',
        resize: '调整窗口大小',
        expandSection: '展开这一组',
        collapseSection: '折叠这一组',
        calendar: '日历',
        prevMonth: '上个月',
        nextMonth: '下个月',
        thisMonth: '今天',
        pickerLabel: '选择月份',
        prevYear: '上一年',
        nextYear: '下一年',
        yearView: '切换到年视图',
        backToMonth: '返回月视图',
        yearLabel: '{year}年',
        thisYear: '今年',
        calendarYearHint: '点某个月回到月历 · Esc 返回',
        agendaToday: '今天',
        agendaTomorrow: '明天',
        agendaYesterday: '昨天',
        agendaInDays: '{n} 天后',
        agendaAgo: '{n} 天前',
        overdueBy: '逾期 {n} 天',
        dueToday: '今天到期',
        dueIn: '{n} 天后',
        weekday: '一,二,三,四,五,六,日',
        dateLocale: 'zh-CN',
        monthNames: '1月,2月,3月,4月,5月,6月,7月,8月,9月,10月,11月,12月',
        lane: '分类',
        laneGraded: '硬考核',
        laneMain: '主线',
        laneCreative: '创作',
        laneExplore: '探索',
        tabBoard: '全部',
        tabRecent: '最近',
        tabMatrix: '四象限',
        tabTimeline: '时间线',
        calMonth: '月',
        calWeek: '周',
        calTimeline: '时间线',
        coursesLabel: '课程与日程',
        coursesEmpty: '这一天没有课',
        timelineModeTracks: '分任务',
        timelineModeAgenda: '议程',
        timelineWeekGap: '这一周没有安排',
        timelineWeekGapMany: '连续 {n} 周没有安排',
        timelineSpansTitle: '一直在进行的 · 没有单一截止日',
        timelineSpanEnds: '{d} 结束',
        timelineSpanLeft: '还剩 {n} 天',
        timelineSpanOver: '已过 {n} 天',
        timelineDaysAhead: '{n} 天后',
        timelineDueToday: '今天',
        timelineOverdue: '逾期 {n} 天',
        timelineNodeCount: '{n} 个节点',
        timelineOpenTask: '打开任务',
        timelineNodes: '个节点',
        timelineAll: '全部任务',
        timelineEmpty: '还没有带里程碑或截止日的任务',
        timelineEmptyHint: '给任务加一个截止日或里程碑，它就会出现在这里',
        timelineDeadline: '截止',
        timelineError: '时间线渲染失败',
        timelineToday: '今天',
        timelineWindow2w: '2周',
        timelineWindow30d: '30天',
        timelineWindow3m: '3月',
        timelineWindowAll: '全部',
        timelinePrev: '上一段',
        timelineNext: '下一段',
        timelineWindowEmpty: '这个区间还没有任务',
        timelineWindowEmptyHint: '换一个区间，或切到「全部」',
        timelineMilestoneLegend: '里程碑',
        timelineBlockLegend: '课程/日程',
        timelineMergedHint: '每个任务每天一行，种类做成标签',
        timelineTasksLabel: '任务',
        timelineChildren: '{n} 子项',
        timelineUnder: '隶属',
        timelineGroup: '分组',
        timelineZoomIn: '放大时间粒度',
        timelineZoomOut: '缩小时间粒度',
        timelineFit: '适配',
        timelineBrushHint: '在时间尺上拖动，选择一段时间并放大；双击恢复',
        milestoneCount: '{done}/{total} 里程碑',
        editTask: '编辑',
        newTask: '新建任务',
        newTaskHint: '填个标题就能建，其余可展开或建完再补',
        newTaskMore: '更多选项',
        newTaskQuick: '一句话速记',
        newTaskQuickPlaceholder: '标题 @2026-12-20 !2h —— 回车填入下方表单',
        newTaskQuickFill: '已填入表单',
        newTaskQuickApply: '填入',
        quickAddNeedTitle: '标题不能为空',
        editorEditTitle: '编辑任务',
        editorCreateTitle: '新建任务',
        editorTemplate: '套用模板（周报 / 实验报告 / 复盘）',
        rescheduleHint: '拖到另一天即可改截止日',
        rescheduleFailed: '改期失败',
        editorBack: '返回',
        editorSave: '保存',
        editorSaving: '保存中…',
        editorSaved: '已保存',
        editorSlug: 'slug（创建后不可改）',
        editorTitleField: '任务名（简短）',
        editorDescription: '详细描述（显示在标题下方）',
        editorStatus: '状态',
        editorLine: '分类',
        editorDeadline: '截止日',
  editorRepeat: '重复',
        editorJudge: '裁判',
        editorKind: '类型（可选）',
        editorParent: '父任务（可选）',
        editorPriority: '优先级（留空=按截止日算）',
        editorUrgency: '紧急度 0–100',
        editorImportance: '重要度 0–100',
        editorEffortHuman: '人工工时',
        editorEffortAi: 'AI 工时',
        editorAiDoable: 'AI 可做',
        editorMatrixHidden: '四象限不显示',
        boardTitle: '任务看板',
        boardEdit: '编辑',
        boardStatus: '状态',
        boardTimeline: '时间线',
        boardResources: '资料与资源',
        boardNoResources: '还没有资料。可以加网页链接、文件或文件夹路径（相对 / 绝对）或 DSH 会话。',
        boardResourceTarget: '网址 / 文件或文件夹路径 / 会话 id',
        boardResourceTitle: '标题（可空）',
        boardSource: '来源对话',
        boardKindLink: '链接',
        boardKindFile: '路径',
        boardKindSession: '会话',
        boardRelatedSessions: '相关会话',
        boardCopyPath: '复制完整路径',
        boardOpen: '用默认应用打开',
        boardPreview: '在侧边栏预览',
        boardProbeMissing: '路径不存在',
        boardProbeDenied: '没有读取权限',
        boardProbeDir: '文件夹',
        boardProbeSize: '大小',
        boardOpenFailed: '无法打开，已复制路径',
        boardInvalidResource: '链接需以 http(s) 开头；其余填文件或文件夹路径、会话 id',
        boardDuplicateResource: '这条资料已经加过了',
        boardCopySlug: '复制 slug',
        boardCopied: '已复制',
        boardProgress: '进度',
        boardNoMilestones: '这个任务还没有里程碑',
        boardDaysLeft: '还剩 {n} 天',
        boardOverdue: '逾期 {n} 天',
        boardNoTitle: '（无标题）',
        editorGoals: '目标 id（逗号分隔）',
        smartReadiness: 'SMART',
        smartReady: '五项齐备',
        smartMissing: '缺：',
        smartSep: '、',
        smartSpecific: '具体',
        smartMeasurable: '可衡量',
        smartAchievable: '可实现',
        smartRelevant: '相关',
        smartTimeBound: '有时限',
        editorGoal: '目标',
        editorSubtasks: '子项',
        editorAcceptance: '验收标准',
        editorBlocker: '阻塞',
        editorReview: '待验收（给 owner 看）',
        editorMilestones: '里程碑',
        editorSchedule: '时间规则（每行一条：时间 | 地点 | 周次）',
        editorProgress: '进度（只读，由 todo_note 追加）',
        editorAddRow: '+ 加一行',
        editorRemove: '删除',
        editorMilestoneDate: '日期',
        editorMilestoneTitle: '里程碑标题',
        editorNoPriority: '自动',
        editorLoadFailed: '读取任务失败',
        editorSaveFailed: '保存失败',
        editorCreateFailed: '创建失败',
        editorTitleRequired: '标题不能为空',
        matrixEmpty: '还没有可画的任务',
        matrixHint: '每个圆点是一个待办，点开看详情',
        matrixHide: '四象限不显示',
        matrixUnhide: '放回四象限',
        matrixShowHidden: '显示已隐藏 {n} 个',
        matrixHideHidden: '收起已隐藏 {n} 个',
        matrixAxisX: '紧急 →',
        matrixAxisY: '↑ 重要',
        matrixUrgency: '紧急',
        matrixImportance: '重要',
        matrixScore: '紧急 {u} · 重要 {i}',
        matrixWhy: '判据',
        settings: '设置',
        profileTitle: '用户画像与目标',
        profileAbout: '关于我',
        profileGoals: '长期目标（重要度的判据）',
        profileCreed: '信条',
        profileAddGoal: '加一个目标',
        profileRemove: '删除',
        profileSave: '保存',
        profileSaving: '保存中…',
        profileCancel: '取消',
        profileGoalId: 'id',
        profileGoalTitle: '目标',
        profileGoalWeight: '权重',
        profileGoalHorizon: '期限',
        profileGoalMetric: '指标',
        profileGoalMetricPlaceholder: '% 课程通过',
        profileGoalTarget: '目标 %',
        goalMet: '已达标',
        goalOverdue: '已逾期',
        profileLoadFailed: '读取画像失败',
        profileSaveFailed: '保存失败',
        profileScoring: '评分参数（高级）',
        scoreGoalFactor: '目标系数',
        scoreLeverageMax: '依赖上限',
        scoreUnlinked: '未挂目标分',
        scoreUrgentAt: '紧急分界',
        scoreImportantAt: '重要分界',
        scoreFocusHours: '每日专注小时',
        scoreUrgencyA: '曲线 A（锐度）',
        scoreUrgencyB: '曲线 B（人机切换）',
        scoreUrgencyC: '曲线 C（偏移）',
        settingsTitle: '设置',
        settingsBack: '返回',
        settingsPolicy: '判据',
        settingsPolicyHint: '目标权重决定重要度，评分参数决定四象限的坐标；保存后对所有会话生效。',
        settingsAdvanced: '曲线参数（高级）',
        settingsData: '数据',
        settingsLedgerRoot: '账本目录',
        settingsReload: '重新读取',
        settingsResetScoring: '恢复默认值',
        settingsSaved: '已保存',
        settingsTabGoals: '目标',
        settingsTabScoring: '评分',
        settingsTabBehavior: '行为',
        settingsTabData: '数据',
        settingsTabAppearance: '外观',
        settingsAppearanceHint: '每个颜色默认取自宿主主题；下拉选一个主题色，或选「自定义」后再挑具体颜色。点「恢复」会重新跟随主题。',
        settingsAppearanceResetAll: '全部恢复为跟随主题',
        colorUseDefault: '跟随主题',
        colorCustom: '自定义…',
        colorReset: '恢复',
        colorGroupStatus: '状态',
        colorGroupLane: '分类',
        colorGroupKind: '周视图日程',
        colorGroupQuadrant: '四象限',
        kindCourse: '课程',
        kindMeeting: '会议',
        kindExam: '考试',
        kindEvent: '事件',
        kindBlock: '占用',
        settingsGoalsHint: '重要度取自任务所挂目标里的最高权重，所以这张表要少而真。',
        settingsBehaviorInject: '注入提示词',
        settingsBehaviorInjectHint: '关掉后 lanes 规则与快照都不再进入上下文；工具和面板照常可用。',
        settingsBehaviorSnapshot: '每轮快照',
        settingsBehaviorSnapshotHint: '在规则之后附上当前账本状态（到期看板、待复核、进行中）。',
        settingsBehaviorAlarm: '到期提醒',
        settingsBehaviorAlarmHint: '快照开头的 [Deadline board]：逾期或临近到期时提醒我。',
        settingsBehaviorAlarmDays: '提前天数',
        settingsBehaviorAlarmDaysHint: '看板向前看多少天，0 表示只看今天与逾期，范围 0–30。',
        settingsBehaviorCap: '快照字符上限',
        settingsBehaviorCapHint: '超出会截断较旧的内容，范围 200–20000。',
        settingsBehaviorNote: '开关在保存后从下一轮对话开始生效，不用重启。',
        matrixEffort: '预计 人 {h}h · AI {a}h',
        matrixOverdue: '已过期',
        matrixQ1: '重要且紧急',
        matrixQ2: '重要不紧急',
        matrixQ3: '紧急不重要',
        matrixQ4: '不重要不紧急',
        matrixQ1Hint: '立即做',
        matrixQ2Hint: '计划做',
        matrixQ3Hint: '尽快脱手',
        matrixQ4Hint: '少做',
        recentEmpty: '没有最近改动过的任务',
        updatedToday: '今天',
        updatedYesterday: '昨天',
        updatedDaysAgo: '{n} 天前',
        updatedUnknown: '未记录',
        calendarClickHint: '单击查看日程',
        calendarHint: '扩展范围',
        dayEmpty: '这一天没有安排',
        dayEmptyHint: 'Shift 点击另一天可查看一段时间',
        itemCount: '{n} 项',
        rangeClear: '返回单日',
        rangeEmpty: '这个日期范围内没有安排',
        tasksLabel: '到期任务',
        materialsLabel: '资料',
        materialsEmpty: '所选日期没有资料',
        source: '来源',
        sourceTitle: '打开来源会话',
        sourceUnavailable: '当前 DSH 版本不支持会话跳转',
        sourceFailed: '无法打开来源会话',
        materialDot: '这一天有资料',
        tabWeek: '周',
        tabCalendar: '月',
        weekRange: '{from} — {to}',
        prevWeek: '上一周',
        nextWeek: '下一周',
        thisWeek: '本周',
        weekAllDay: '全天',
        weekDeadline: '截止',
        weekOfTerm: '第 {n} 周',
        weekNoClass: '这一周没有课',
        weekGridLabel: '周视图课表',
        weekKind: '到期',
        weekEmpty: '没有安排',
        dayDetailTitle: '当日详情',
        scheduleLabel: '日程',
        scheduleEmpty: '还没有课程或会议，用 todo_schedule 添加',
        scheduleKindCourse: '课',
        scheduleKindMeeting: '会',
        scheduleKindExam: '考',
        scheduleKindEvent: '事',
        scheduleKindBlock: '占',
        dayDetail: '当天详情',
        dayBack: '返回',
        noTaskThatDay: '这天没有到期任务',
      },
      en: {
        title: 'Todo ledger',
        description: "The global ledger: in progress, to do, awaiting review, blocked",
        loading: 'Reading the ledger…',
        absent: 'No _todo/ or todo/ ledger at the ledger root yet',
        inconsistent: 'Ledger is inconsistent: queue, index and task files disagree',
        error: 'Could not read the ledger',
        stale: 'Showing the last successful read; retrying…',
        noSession: 'Select a conversation to view the global ledger',
        unbound: 'The ledger root is not resolved yet; retrying as the session loads',
        empty: 'No active tasks registered in this ledger; archived tasks are not shown',
        createLedger: 'Create ledger',
        createLedgerHint: 'No ledger on this machine yet. Create the _todo/ directory here, then you can add tasks.',
        creatingLedger: 'Creating…',
        createLedgerFailed: 'Could not create the ledger',
        searchPlaceholder: 'Search tasks…',
        filterAll: 'All',
        noMatch: 'No tasks match',
        history: 'History',
        historyTitle: 'Completed / archived',
        historyEmpty: 'Nothing archived yet',
        historyLoadFailed: 'Could not read the archive',
        historyOutcome: 'Outcome',
        historyEvidence: 'Evidence',
        historySignoff: 'Sign-off',
        historyLeftover: 'Leftover',
        archivedOn: 'Archived',
        historyBack: 'Back',
        historyRestore: 'Undo archive (restore to board)',
        historyTrash: 'Removed (recoverable)',
        historyRemovedOn: 'Removed',
        historyTrashReason: 'Reason',
        historyTrashRestore: 'Restore to board',
        historySearch: 'Search archived text…',
        historyRestored: 'Restored',
        historyRestoreFailed: 'Restore failed',
        dropTask: 'Drop',
        dropReasonPlaceholder: 'Why drop it? (kept in the archive record)',
        dropConfirm: 'Drop this task? It moves to the archive and can be found under History.',
        dropCancel: 'Cancel',
        dropConfirmBtn: 'Confirm drop',
        dropFailed: 'Could not drop',
        exportData: 'Export JSON',
        exporting: 'Exporting…',
        exportFailed: 'Export failed',
        backupNow: 'Back up now',
        backingUp: 'Backing up…',
        backedUp: 'Backed up to',
        backupFailed: 'Backup failed',
        settingsPreview: 'Prompt preview',
        settingsPreviewHint: 'The exact lanes section injected for the model this turn (rules + current snapshot), rendered by the host.',
        previewSnapshot: 'Generate preview',
        previewLoading: 'Generating…',
        previewFailed: 'Preview failed',
        previewDisabled: 'Prompt injection is turned off in Behavior; the tools and panel still work.',
        refresh: 'Refresh',
        accept: 'Accept',
        accepting: 'Accepting…',
        acceptFailed: 'Could not accept',
        acceptTitle: 'Sign this task off',
        acceptHint: 'Both lines are written verbatim into the archive record, where you and the agent will read them later.',
        acceptEvidenceLabel: 'What you actually checked',
        acceptEvidencePlaceholder: 'e.g. ran npm test — 63/63 passed; opened the panel and looked at all three views',
        acceptSignoffLabel: 'Your sign-off',
        acceptSignoffPlaceholder: 'In your own words, e.g. "ok, ship it"',
        acceptNeedsBoth: 'Both the evidence and the sign-off are required: they are the only true words in the archive record.',
        acceptConfirm: 'Sign off and archive',
        acceptCancel: 'Cancel',
        taskStart: 'Start',
        taskPause: 'Pause',
        taskResume: 'Resume',
        taskDone: 'Finish',
        taskReopen: 'Reopen',
        taskActions: 'Task actions',
        actionFailed: 'Action failed',
        actionBusy: 'Working…',
        statusSet: 'Status updated',
        focusTitle: 'Next up',
        focusHint: 'Ranked by importance × urgency ÷ effort left',
        capacityOver: 'Over-booked by {h}h this week',
        capacityLoad: '{load}h due in {days}d / {available}h available',
        boardReview: 'Review request',
        boardReviewMissing: 'No review request was written, so this sign-off would be blind.',
        goalProgressLabel: 'Done {done}/{total}',
        openTask: 'Open',
        viewsLabel: 'Views',
        lastLoaded: 'Updated {n}s ago',
        lastLoadedNow: 'Updated just now',
        doing: 'In progress',
        todo: 'To do',
        review: 'Awaiting review',
        blocked: 'Blocked',
        launcher: 'Todo',
        launcherLabel: 'Open the Todo ledger window',
        close: 'Close',
        move: 'Move window',
        resize: 'Resize window',
        expandSection: 'Expand this group',
        collapseSection: 'Collapse this group',
        calendar: 'Calendar',
        prevMonth: 'Previous month',
        nextMonth: 'Next month',
        thisMonth: 'Today',
        pickerLabel: 'Choose month',
        prevYear: 'Previous year',
        nextYear: 'Next year',
        yearView: 'Switch to the year view',
        backToMonth: 'Back to the month view',
        yearLabel: '{year}',
        calendarYearHint: 'Pick a month to zoom back · Esc to leave',
        agendaToday: 'Today',
        agendaTomorrow: 'Tomorrow',
        agendaYesterday: 'Yesterday',
        agendaInDays: 'in {n} days',
        agendaAgo: '{n} days ago',
        overdueBy: '{n}d overdue',
        dueToday: 'due today',
        dueIn: 'in {n}d',
        weekday: 'Mo,Tu,We,Th,Fr,Sa,Su',
        dateLocale: 'en-US',
        monthNames: 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec',
        lane: 'Category',
        laneGraded: 'Graded',
        laneMain: 'Main',
        laneCreative: 'Creative',
        laneExplore: 'Explore',
        tabBoard: 'All',
        tabRecent: 'Recent',
        tabMatrix: 'Matrix',
        tabTimeline: 'Timeline',
        calMonth: 'Month',
        calWeek: 'Week',
        calTimeline: 'Timeline',
        coursesLabel: 'Schedule',
        coursesEmpty: 'No classes this day',
        timelineModeTracks: 'By task',
        timelineModeAgenda: 'Agenda',
        timelineWeekGap: 'Nothing this week',
        timelineWeekGapMany: '{n} weeks with nothing',
        timelineSpansTitle: 'Ongoing · no single due date',
        timelineSpanEnds: 'ends {d}',
        timelineSpanLeft: '{n}d left',
        timelineSpanOver: '{n}d past',
        timelineDaysAhead: 'in {n}d',
        timelineDueToday: 'today',
        timelineOverdue: '{n}d overdue',
        timelineNodeCount: '{n} nodes',
        timelineOpenTask: 'Open task',
        timelineNodes: 'nodes',
        timelineAll: 'All tasks',
        timelineEmpty: 'No task has a milestone or a deadline yet',
        timelineEmptyHint: 'Add a deadline or a milestone and it appears here',
        timelineDeadline: 'Deadline',
        timelineError: 'Timeline failed to render',
        timelineToday: 'Today',
        timelineWindow2w: '2w',
        timelineWindow30d: '30d',
        timelineWindow3m: '3m',
        timelineWindowAll: 'All',
        timelinePrev: 'Previous period',
        timelineNext: 'Next period',
        timelineWindowEmpty: 'Nothing in this window',
        timelineWindowEmptyHint: 'Try another window, or All',
        timelineMilestoneLegend: 'Milestone',
        timelineBlockLegend: 'Class / entry',
        timelineMergedHint: 'One row per task per day; kinds as tags',
        timelineTasksLabel: 'Task',
        timelineChildren: '{n} sub',
        timelineUnder: 'in',
        timelineGroup: 'Group',
        timelineZoomIn: 'Zoom in',
        timelineZoomOut: 'Zoom out',
        timelineFit: 'Fit',
        timelineBrushHint: 'Drag on the ruler to pick a range; double-click to reset',
        milestoneCount: '{done}/{total} milestones',
        editTask: 'Edit',
        newTask: 'New task',
        newTaskHint: 'A title is enough; expand for more or fill it in later',
        newTaskMore: 'More options',
        newTaskQuick: 'One-line',
        newTaskQuickPlaceholder: 'Title @2026-12-20 !2h — Enter to fill the form',
        newTaskQuickFill: 'Filled in',
        newTaskQuickApply: 'Fill',
        quickAddNeedTitle: 'A title is required',
        editorEditTitle: 'Edit task',
        editorCreateTitle: 'New task',
        editorTemplate: 'Start from a template (weekly / lab / retro)',
        rescheduleHint: 'Drag to another day to move the deadline',
        rescheduleFailed: 'Reschedule failed',
        editorBack: 'Back',
        editorSave: 'Save',
        editorSaving: 'Saving…',
        editorSaved: 'Saved',
        editorSlug: 'slug (fixed after creation)',
        editorTitleField: 'Task name (short)',
        editorDescription: 'Detailed description (shown below the title)',
        editorStatus: 'Status',
        editorLine: 'Category',
        editorDeadline: 'Deadline',
  editorRepeat: 'Repeat',
        editorJudge: 'Judge',
        editorKind: 'Kind (optional)',
        editorParent: 'Parent task (optional)',
        editorPriority: 'Priority (blank = from deadline)',
        editorUrgency: 'Urgency 0–100',
        editorImportance: 'Importance 0–100',
        editorEffortHuman: 'Human hours',
        editorEffortAi: 'AI hours',
        editorAiDoable: 'AI can do it',
        editorMatrixHidden: 'Hide from matrix',
        boardTitle: 'Task board',
        boardEdit: 'Edit',
        boardStatus: 'Status',
        boardTimeline: 'Timeline',
        boardResources: 'Resources',
        boardNoResources: 'No resources yet. Add a web link, a file/folder path (relative or absolute) or a DSH conversation.',
        boardResourceTarget: 'URL / file or folder path / session id',
        boardResourceTitle: 'Title (optional)',
        boardSource: 'Source conversation',
        boardKindLink: 'Link',
        boardKindFile: 'Path',
        boardKindSession: 'Session',
        boardRelatedSessions: 'Related conversations',
        boardCopyPath: 'Copy full path',
        boardOpen: 'Open in default app',
        boardPreview: 'Preview in sidebar',
        boardProbeMissing: 'Path not found',
        boardProbeDenied: 'No read permission',
        boardProbeDir: 'Folder',
        boardProbeSize: 'Size',
        boardOpenFailed: 'Could not open; path copied instead',
        boardInvalidResource: 'A link must start with http(s); otherwise enter a file/folder path or a session id',
        boardDuplicateResource: 'This resource is already added',
        boardCopySlug: 'Copy slug',
        boardCopied: 'Copied',
        boardProgress: 'Progress',
        boardNoMilestones: 'No milestones on this task yet',
        boardDaysLeft: '{n} days left',
        boardOverdue: 'overdue {n} days',
        boardNoTitle: '(untitled)',
        editorGoals: 'Goal ids (comma separated)',
        smartReadiness: 'SMART',
        smartReady: 'all five met',
        smartMissing: 'missing: ',
        smartSep: ', ',
        smartSpecific: 'specific',
        smartMeasurable: 'measurable',
        smartAchievable: 'achievable',
        smartRelevant: 'relevant',
        smartTimeBound: 'time-bound',
        editorGoal: 'Goal',
        editorSubtasks: 'Subtasks',
        editorAcceptance: 'Acceptance criteria',
        editorBlocker: 'Blocker',
        editorReview: 'Review request (shown to the owner)',
        editorMilestones: 'Milestones',
        editorSchedule: 'Time rules (one per line: when | place | weeks)',
        editorProgress: 'Progress (read-only, appended by todo_note)',
        editorAddRow: '+ Add row',
        editorRemove: 'Remove',
        editorMilestoneDate: 'Date',
        editorMilestoneTitle: 'Milestone title',
        editorNoPriority: 'auto',
        editorLoadFailed: 'Could not load the task',
        editorSaveFailed: 'Save failed',
        editorCreateFailed: 'Create failed',
        editorTitleRequired: 'A title is required',
        matrixEmpty: 'No tasks to plot yet',
        matrixHint: 'Each dot is one task — tap it for details',
        matrixHide: 'Hide from matrix',
        matrixUnhide: 'Show in matrix',
        matrixShowHidden: 'Show {n} hidden',
        matrixHideHidden: 'Hide {n} hidden',
        matrixAxisX: 'Urgency →',
        matrixAxisY: '↑ Importance',
        matrixUrgency: 'Urgency',
        matrixImportance: 'Importance',
        matrixScore: 'Urgency {u} · Importance {i}',
        matrixWhy: 'Why',
        settings: 'Settings',
        profileTitle: 'Profile & goals',
        profileAbout: 'About',
        profileGoals: 'Long-term goals (the judge for importance)',
        profileCreed: 'Creed',
        profileAddGoal: 'Add a goal',
        profileRemove: 'Remove',
        profileSave: 'Save',
        profileSaving: 'Saving…',
        profileCancel: 'Cancel',
        profileGoalId: 'id',
        profileGoalTitle: 'goal',
        profileGoalWeight: 'weight',
        profileGoalHorizon: 'horizon',
        profileGoalMetric: 'metric',
        profileGoalMetricPlaceholder: '% course pass',
        profileGoalTarget: 'target %',
        goalMet: 'met',
        goalOverdue: 'overdue',
        profileLoadFailed: 'Could not load the profile',
        profileSaveFailed: 'Could not save',
        profileScoring: 'Scoring (advanced)',
        scoreGoalFactor: 'Goal factor',
        scoreLeverageMax: 'Leverage max',
        scoreUnlinked: 'Unlinked score',
        scoreUrgentAt: 'Urgent split',
        scoreImportantAt: 'Important split',
        scoreFocusHours: 'Focus h/day',
        scoreUrgencyA: 'Curve A (sharpness)',
        scoreUrgencyB: 'Curve B (AI blend)',
        scoreUrgencyC: 'Curve C (offset)',
        settingsTitle: 'Settings',
        settingsBack: 'Back',
        settingsPolicy: 'Judgement',
        settingsPolicyHint: 'Goal weights decide importance; the scoring coefficients place tasks on the matrix. Saved values apply to every session.',
        settingsAdvanced: 'Curve coefficients (advanced)',
        settingsData: 'Data',
        settingsLedgerRoot: 'Ledger root',
        settingsReload: 'Reload',
        settingsResetScoring: 'Reset to defaults',
        settingsSaved: 'Saved',
        settingsTabGoals: 'Goals',
        settingsTabScoring: 'Scoring',
        settingsTabBehavior: 'Behaviour',
        settingsTabData: 'Data',
        settingsTabAppearance: 'Appearance',
        settingsAppearanceHint: 'Every colour defaults to a host theme token; pick a theme colour, or "Custom" to choose a specific one. "Reset" returns it to the theme.',
        settingsAppearanceResetAll: 'Reset all to theme',
        colorUseDefault: 'Follow theme',
        colorCustom: 'Custom…',
        colorReset: 'Reset',
        colorGroupStatus: 'Status',
        colorGroupLane: 'Category',
        colorGroupKind: 'Week view',
        colorGroupQuadrant: 'Matrix',
        kindCourse: 'Course',
        kindMeeting: 'Meeting',
        kindExam: 'Exam',
        kindEvent: 'Event',
        kindBlock: 'Block',
        settingsGoalsHint: 'Importance takes the highest weight among the goals a task serves, so keep this table short and honest.',
        settingsBehaviorInject: 'Inject prompt',
        settingsBehaviorInjectHint: 'Off removes both the lanes rules and the snapshot from context; tools and the panel keep working.',
        settingsBehaviorSnapshot: 'Per-turn snapshot',
        settingsBehaviorSnapshotHint: 'Append the current ledger state (deadline board, review, in progress) after the rules.',
        settingsBehaviorAlarm: 'Deadline alarm',
        settingsBehaviorAlarmHint: 'The [Deadline board] block that opens the snapshot when something is overdue or due soon.',
        settingsBehaviorAlarmDays: 'Days ahead',
        settingsBehaviorAlarmDaysHint: 'How far the board looks ahead; 0 shows only today and overdue, range 0–30.',
        settingsBehaviorCap: 'Snapshot character cap',
        settingsBehaviorCapHint: 'Longer snapshots drop the oldest parts; 200–20000.',
        settingsBehaviorNote: 'Changes apply from the next turn after saving; no restart needed.',
        matrixEffort: 'Est. human {h}h · AI {a}h',
        matrixOverdue: 'Overdue',
        matrixQ1: 'Urgent & important',
        matrixQ2: 'Important, not urgent',
        matrixQ3: 'Urgent, not important',
        matrixQ4: 'Neither',
        matrixQ1Hint: 'Do first',
        matrixQ2Hint: 'Schedule',
        matrixQ3Hint: 'Delegate',
        matrixQ4Hint: 'Eliminate',
        recentEmpty: 'Nothing changed recently',
        updatedToday: 'today',
        updatedYesterday: 'yesterday',
        updatedDaysAgo: '{n}d ago',
        updatedUnknown: 'undated',
        calendarClickHint: 'Click to view the day',
        calendarHint: 'extend the range',
        dayEmpty: 'Nothing scheduled for this day',
        dayEmptyHint: 'Shift-click another day to view a span',
        itemCount: '{n} items',
        rangeClear: 'Single day',
        rangeEmpty: 'Nothing scheduled in this range',
        tasksLabel: 'Tasks due',
        materialsLabel: 'Materials',
        materialsEmpty: 'No materials on the selected date',
        source: 'Source',
        sourceTitle: 'Open the source conversation',
        sourceUnavailable: 'This DSH version does not support conversation navigation',
        sourceFailed: 'Could not open the source conversation',
        materialDot: 'This day has materials',
        tabWeek: 'Week',
        tabCalendar: 'Month',
        weekRange: '{from} — {to}',
        prevWeek: 'Previous week',
        nextWeek: 'Next week',
        thisWeek: 'This week',
        weekAllDay: 'All day',
        weekDeadline: 'Due',
        weekOfTerm: 'Week {n}',
        weekNoClass: 'No classes this week',
        weekGridLabel: 'Week timetable',
        thisYear: 'This year',
        weekKind: 'Due',
        weekEmpty: 'Nothing scheduled',
        dayDetailTitle: 'Day detail',
        scheduleLabel: 'Schedule',
        scheduleEmpty: 'No classes or meetings yet — add some with todo_schedule',
        scheduleKindCourse: 'Class',
        scheduleKindMeeting: 'Meeting',
        scheduleKindExam: 'Exam',
        scheduleKindEvent: 'Event',
        scheduleKindBlock: 'Block',
        dayDetail: 'Day details',
        dayBack: 'Back',
        noTaskThatDay: 'No tasks due this day',
      },
    };
    let localeService = null;
    let localeTranslate = null;
    let navigationService = null;
    let sessionService = null;

    // 0.3 replaced the `sessions.open(id)` client service with
    // `uiWorkspace.openSession(id)`. Both are still accepted so one bundle can
    // serve every runtime its `engines.dsh` range claims.
    function canOpenSession() {
      if (typeof navigationService?.openSession === 'function') return true;
      return typeof sessionService?.open === 'function';
    }

    async function openSessionById(sessionId) {
      if (typeof navigationService?.openSession === 'function') {
        await navigationService.openSession(sessionId);
        return;
      }
      if (typeof sessionService?.open === 'function') {
        await sessionService.open(sessionId);
        return;
      }
      throw new Error('no session navigation service');
    }

    function translate(key) {
      if (typeof localeTranslate === 'function') {
        try {
          const value = localeTranslate(key);
          if (typeof value === 'string' && value !== key) return value;
        } catch {}
      }
      return MESSAGES.en[key] ?? key;
    }

    // A blank panel leaves no console for the user to read, so every uncaught
    // client error is also posted to /lanes/client-log and appended under
    // `_todo/context/client-log.ndjson`.
    function reportClientError(kind, error, info) {
      try {
        const message = `${kind}: ${error && (error.message || error) ? (error.message || error) : 'unknown error'}`;
        const stack = error && error.stack ? String(error.stack) : info && info.componentStack ? String(info.componentStack) : '';
        if (typeof fetch === 'function') {
          fetch('/lanes/client-log', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ message, stack, url: typeof location !== 'undefined' ? String(location.href) : '' }),
          }).catch(() => {});
        }
      } catch {}
    }

    function useLocaleRevision() {      const [, setRevision] = React.useState(0);
      React.useEffect(() => {
        if (typeof localeService?.subscribe !== 'function') return undefined;
        return localeService.subscribe(() => setRevision((value) => value + 1));
      }, []);
    }

    // ===== § http ==============================================================
    // the one read of /lanes/projection
    // =====================================================================

    async function load(sessionId, signal) {
      const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
      const response = await fetch(`${ROUTE}${query}`, { signal, headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    }

    // ===== § styles ============================================================
    // inline style objects — no CSS framework, no class names
    // =====================================================================

    const styles = {
      shell: { position: 'relative', display: 'flex', flexDirection: 'column', gap: '12px', padding: '14px 16px 10px', minHeight: 0, minWidth: 0, flex: '1 1 auto', fontSize: '12.5px', lineHeight: 1.48, color: 'var(--dsw-alias-label-primary)', WebkitFontSmoothing: 'antialiased', MozOsxFontSmoothing: 'grayscale' },
      toolbar: { display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 },
      toolbarActions: { display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, marginLeft: 'auto' },
      // Two sizes for every button family, so a compact control never has to
      // re-declare font size and padding at the call site.
      btnSm: { fontSize: '11.5px', padding: '4px 12px', lineHeight: '1.3', whiteSpace: 'nowrap' },
      btnXs: { fontSize: '11px', padding: '3px 10px', lineHeight: '1.3', whiteSpace: 'nowrap' },
      // ---- the one segmented control -------------------------------------
      // There used to be five of these, each with its own radius, padding and
      // weight: the view tabs, the calendar month/week switch, the settings
      // tabs, the timeline window/mode/zoom groups, and the status filter
      // chips. Same idea drawn five times reads as five different controls, so
      // every one of them is now this pair of objects through `Segmented`.
      // `seg` is the rail (a nested surface), `segBtn` the flat idle cell, and
      // `segBtnActive` the raised one — the only difference between states is
      // the layer swap, which is what makes them read as one family.
      seg: { display: 'inline-flex', alignItems: 'center', gap: '2px', flexShrink: 0, padding: '3px', borderRadius: '999px', background: 'var(--dsw-alias-bg-layer-2)', minWidth: 0 },
      segScroll: { overflowX: 'auto', scrollbarWidth: 'none' },
      segBtn: { flex: '0 1 auto', minWidth: 0, padding: '4px 12px', background: 'transparent', border: 0, borderRadius: '999px', font: 'inherit', fontSize: '11.5px', fontWeight: 500, lineHeight: '17px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', outlineOffset: '1px', transition: 'background-color .14s ease, color .14s ease, box-shadow .14s ease' },
      segBtnActive: { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', fontWeight: 600, boxShadow: '0 1px 2px rgba(0, 0, 0, 0.08)' },
      segBtnIcon: { padding: '3px 9px' },
      // ---- the one chip --------------------------------------------------
      // A chip is not a segment: it never sits on a rail, it carries a count,
      // and it is dismissed rather than switched. It shares the pill radius and
      // the type scale so the two still look related.
      chip: { display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '3px 10px', borderRadius: '999px', background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', font: 'inherit', fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', transition: 'background-color .14s ease, color .14s ease, border-color .14s ease', whiteSpace: 'nowrap' },
      chipActive: { background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 13%, transparent)', borderColor: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent)', color: 'var(--dsw-alias-state-business-primary)', fontWeight: 600 },
      chipCount: { fontVariantNumeric: 'tabular-nums', opacity: 0.75 },
      // ---- the one view header -------------------------------------------
      // Every full-page surface in the panel (task board, task editor, History,
      // settings, the day page) heads itself with this: one back control, one
      // title, one action cluster. They were four separate headers before and
      // the title sizes had already drifted apart (14 / 15 / 16 / 18px).
      viewHead: { display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, minWidth: 0 },
      viewHeadBack: { flexShrink: 0, padding: '3px 10px', background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '999px', font: 'inherit', fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', transition: 'background-color .14s ease', whiteSpace: 'nowrap' },
      viewHeadTitle: { flex: '1 1 auto', minWidth: 0, fontSize: '15px', fontWeight: 650, color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', letterSpacing: '-.01em' },
      viewHeadSub: { flexShrink: 0, fontSize: '10.5px', fontWeight: 600, padding: '2px 9px', borderRadius: '999px', border: '1px solid var(--dsw-alias-border-l1)', color: 'var(--dsw-alias-label-secondary)' },
      viewHeadActions: { display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, marginLeft: 'auto' },
      // ---- the one task action bar ---------------------------------------
      // The next legal moves for a task, as buttons. Hovering the row or the
      // board tail is enough to act on a task without opening its editor.
      actionRow: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px', minWidth: 0 },
      actionBtn: { flexShrink: 0, padding: '2px 10px', background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '999px', font: 'inherit', fontSize: '10.5px', fontWeight: 600, lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', whiteSpace: 'nowrap', outlineOffset: '1px', transition: 'background-color .14s ease, color .14s ease, border-color .14s ease' },
      actionBtnPrimary: { borderColor: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent)', background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent)', color: 'var(--dsw-alias-state-business-primary)' },
      actionBtnAccept: { borderColor: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, transparent)', background: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent)', color: TONE.accept },
      actionBtnMuted: { color: 'var(--dsw-alias-label-tertiary)' },
      actionBtnDisabled: { opacity: 0.45, cursor: 'default' },
      focusCard: { display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px 12px', borderRadius: '14px', border: '1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 18%, var(--dsw-alias-border-l1))', background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 4%, var(--dsw-alias-bg-layer-2))', flexShrink: 0 },
      focusCapacity: { fontSize: '11px', lineHeight: '16px', fontVariantNumeric: 'tabular-nums' },
      // One control row, every view. Search and status chips come first, in the
      // same order on all three views, so moving between them does not move the
      // controls under the pointer; a view's own exclusive switch (the
      // calendar's Month/Week/Timeline) trails at the end, where it displaces
      // nothing.
      filterRow: { display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, flexWrap: 'wrap', rowGap: '6px' },
      filterTrail: { display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, marginLeft: 'auto' },
      searchInput: { flex: '1 1 120px', minWidth: 0, padding: '6px 12px', font: 'inherit', fontSize: '12px', lineHeight: '16px', borderRadius: '999px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-primary)', transition: 'border-color .14s ease, background-color .14s ease' },
      filterChips: { display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, maxWidth: '100%', overflowX: 'auto', scrollbarWidth: 'none' },
      createLedger: { marginTop: '10px', padding: '7px 16px', font: 'inherit', fontSize: '12px', fontWeight: 600, borderRadius: '999px', border: '1px solid var(--dsw-alias-state-business-primary)', background: 'var(--dsw-alias-state-business-primary)', color: 'var(--dsw-alias-label-on-color, #fff)', cursor: 'pointer', transition: 'opacity .14s ease, transform .14s ease', whiteSpace: 'nowrap' },
      body: { display: 'flex', flexDirection: 'column', gap: '16px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overflowX: 'hidden', overscrollBehavior: 'contain', scrollbarGutter: 'stable', paddingRight: 4 },
      sectionTitle: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', textTransform: 'uppercase', letterSpacing: '.06em', fontSize: '11px', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)', padding: '2px 2px' },
      sectionToggle: { width: '100%', background: 'transparent', border: 0, padding: 0, font: 'inherit', cursor: 'pointer', textAlign: 'left' },
      chevron: { width: '10px', flexShrink: 0, opacity: 0.6 },
      sectionLabel: { display: 'flex', alignItems: 'center', gap: '7px', flex: '1 1 auto', minWidth: 0 },
      dot: { width: '7px', height: '7px', borderRadius: '50%', display: 'inline-block' },
      countPill: { padding: '1px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: 600, lineHeight: '16px', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)' },
      list: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '7px' },
      // The one card. Every list that shows a task, a material or a course draws
      // this surface: same radius, padding, border weight and background token.
      // Before this there were three (item / recentRow / focusRow) whose radius
      // ran 12 / 10 / 8 and whose border ran 55% / 45% / none, so the same task
      // changed shape depending on which tab it was seen in.
      item: { display: 'flex', flexDirection: 'column', gap: '5px', padding: '10px 12px', borderRadius: '12px', background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 55%, transparent)', lineHeight: 1.42, transition: 'background-color .14s ease, border-color .14s ease, box-shadow .14s ease' },
      // Nested inside another card (the focus strip), the card keeps its shape
      // and only tightens up, so a task never reads as a different object.
      itemCompact: { padding: '7px 9px', gap: '4px', borderRadius: '10px' },
      itemTitle: { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.4, fontWeight: 550, fontSize: '12.5px' },
      itemHead: { display: 'flex', alignItems: 'flex-start', gap: '7px', minWidth: 0 },
      itemMeta: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minWidth: 0 },
      itemMetaLeft: { display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0, overflow: 'hidden' },
      itemMetaRight: { display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 },
      itemStatus: { flexShrink: 0, fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)' },
      itemNote: { fontSize: '10.5px', lineHeight: '15px', color: 'var(--dsw-alias-label-secondary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
      accept: { background: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, transparent)', borderRadius: '999px', padding: '2px 11px', font: 'inherit', fontSize: '11px', fontWeight: 600, cursor: 'pointer', transition: 'background-color .14s ease', lineHeight: '1.3', whiteSpace: 'nowrap' },
      slug: { color: 'var(--dsw-alias-label-tertiary)', fontSize: '10.5px', fontFamily: 'var(--dsw-font-markdown-code-font-family, ui-monospace, monospace)' },
      note: { color: 'var(--dsw-alias-label-secondary)', padding: '10px 0', flexShrink: 0, fontSize: '12px', lineHeight: 1.5 },
      footer: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', color: 'var(--dsw-alias-label-tertiary)', fontSize: '10.5px', flexShrink: 0, paddingTop: '2px' },
      path: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', direction: 'rtl', textAlign: 'left', fontFamily: 'var(--dsw-font-markdown-code-font-family, ui-monospace, monospace)', fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)' },
      action: { background: 'transparent', border: 0, padding: '2px 6px', borderRadius: '999px', color: 'var(--dsw-alias-label-secondary)', font: 'inherit', fontSize: '11px', cursor: 'pointer', textDecoration: 'none', transition: 'background-color .14s ease, color .14s ease', lineHeight: '1.3', whiteSpace: 'nowrap' },
      calendar: { position: 'relative', display: 'flex', flexDirection: 'column', gap: '10px', flexShrink: 0, padding: 0, border: 0, borderRadius: 0, background: 'transparent' },
      monthTrigger: { display: 'inline-flex', alignItems: 'baseline', gap: '7px', minWidth: 0, padding: '2px 6px', margin: '0 -6px', border: 0, borderRadius: '8px', background: 'transparent', font: 'inherit', cursor: 'pointer', outlineOffset: '2px', transition: 'background-color .14s ease' },
      monthTriggerHover: { background: 'var(--dsw-alias-interactive-bg-hover)' },
      gridRow: { display: 'contents' },
      cellMore: { fontSize: '9.5px', lineHeight: '10px', fontWeight: 600, color: 'var(--dsw-alias-label-tertiary)' },
      agendaRel: { fontSize: '11px', fontWeight: 500, color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap' },
      calendarTop: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', padding: '0 0 2px' },
      calendarMonth: { fontVariantNumeric: 'tabular-nums', fontWeight: 700, fontSize: '18px', letterSpacing: '-.02em', color: 'var(--dsw-alias-label-primary)', lineHeight: '22px' },
      calendarYear: { fontVariantNumeric: 'tabular-nums', fontWeight: 500, fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)', lineHeight: '22px' },
      calendarLunar: { fontSize: '11px', lineHeight: '15px', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      calendarNav: { display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0, padding: '3px', borderRadius: '999px', border: 0, background: 'var(--dsw-alias-bg-layer-2)' },
      navButton: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', padding: 0, background: 'transparent', border: 0, borderRadius: '999px', font: 'inherit', fontSize: '15px', lineHeight: 1, color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', outlineOffset: '1px', transition: 'background-color .14s ease, color .14s ease', whiteSpace: 'nowrap' },
      navHover: { background: 'var(--dsw-alias-interactive-bg-hover)', color: 'var(--dsw-alias-label-primary)' },
      todayButton: { height: '24px', padding: '0 10px', background: 'transparent', border: 0, borderRadius: '999px', font: 'inherit', fontSize: '11px', fontWeight: 600, lineHeight: 1, color: 'var(--dsw-alias-label-primary)', cursor: 'pointer', outlineOffset: '1px', transition: 'background-color .14s ease', whiteSpace: 'nowrap' },
      grid: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', rowGap: '3px', columnGap: '2px' },
      weekday: { textAlign: 'center', fontSize: '11px', fontWeight: 600, letterSpacing: '.02em', color: 'var(--dsw-alias-label-secondary)', padding: '2px 0 4px', lineHeight: '14px' },
      weekdayRest: { color: 'var(--dsw-alias-label-caption)' },
      cell: { position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: '1px', padding: '3px 0 13px', minHeight: '44px', minWidth: 0, width: '100%', border: 0, borderRadius: '11px', background: 'transparent', font: 'inherit', fontSize: '13px', fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-primary)', textAlign: 'center', cursor: 'default', outlineOffset: '-1px', transition: 'background-color .14s ease' },
      cellInteractive: { cursor: 'pointer' },
      cellHover: { background: 'var(--dsw-alias-interactive-bg-hover)' },
      cellBlank: { minHeight: '44px' },
      cellOutside: { color: 'var(--dsw-alias-label-caption)' },
      cellDay: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '26px', height: '26px', borderRadius: '999px', lineHeight: 1, padding: '0 2px', fontSize: '13px', transition: 'background-color .14s ease, color .14s ease' },
      cellToday: { color: 'var(--dsw-alias-state-business-primary)', boxShadow: 'inset 0 0 0 1.5px var(--dsw-alias-state-business-primary)', fontWeight: 700 },
      cellDaySelected: { background: 'var(--dsw-alias-state-business-primary)', color: 'var(--dsw-alias-label-on-color)', boxShadow: '0 2px 6px color-mix(in srgb, var(--dsw-alias-state-business-primary) 32%, transparent)', fontWeight: 700 },
      cellDayRange: { background: 'var(--dsw-alias-state-business-tertiary)', color: 'var(--dsw-alias-label-primary)', fontWeight: 600 },
      cellBusy: { fontWeight: 600 },
      cellMark: { maxWidth: '100%', fontSize: '10px', lineHeight: '11px', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      cellMarkFestival: { color: 'var(--dsw-alias-state-error-primary)' },
      cellMarkTerm: { color: 'var(--dsw-alias-state-business-primary)' },
      cellDots: { position: 'absolute', bottom: '3px', left: 0, right: 0, height: '5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px', pointerEvents: 'none' },
      cellDot: { width: '4px', height: '4px', borderRadius: '50%', display: 'inline-block' },
      calendarHint: { display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '5px', flexShrink: 0, marginTop: '2px', paddingTop: '8px', borderTop: '1px solid var(--dsw-alias-border-l1)', fontSize: '10.5px', lineHeight: '16px', color: 'var(--dsw-alias-label-tertiary)' },
      hintKey: { padding: '0 5px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '5px', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)', fontFamily: 'var(--dsw-font-markdown-code-font-family, ui-monospace, monospace)', fontSize: '10px', lineHeight: '15px' },
      agendaHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexShrink: 0, paddingTop: '10px', marginTop: '2px', borderTop: '1px solid var(--dsw-alias-border-l1)' },
      agendaTitle: { display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 },
      agendaDate: { display: 'inline-flex', alignItems: 'baseline', gap: '6px', fontSize: '13px', fontWeight: 650, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
      agendaCount: { fontSize: '10.5px', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)', background: 'var(--dsw-alias-bg-layer-2)', border: 0, borderRadius: '999px', padding: '1px 8px', lineHeight: '16px' },
      lanePill: { flexShrink: 0, fontSize: '10.5px', fontWeight: 600, padding: '0 6px', borderRadius: '999px', border: '1px solid', lineHeight: '16px' },
      dueText: { flexShrink: 0, fontSize: '11px', fontVariantNumeric: 'tabular-nums', fontWeight: 500 },
      rangeClear: { flexShrink: 0, padding: '2px 9px', background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '999px', font: 'inherit', fontSize: '10.5px', lineHeight: '17px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', whiteSpace: 'nowrap' },
      cellPicked: { background: 'var(--dsw-alias-state-business-tertiary)', color: 'var(--dsw-alias-label-primary)' },
      cellAnchor: { boxShadow: 'inset 0 0 0 1px var(--dsw-alias-state-business-primary)' },
      detailSection: { display: 'flex', flexDirection: 'column', gap: '5px' },
      emptyState: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px', padding: '12px 0 14px', borderRadius: 0, border: 0, color: 'var(--dsw-alias-label-secondary)', textAlign: 'left' },
      emptyGlyph: { display: 'none' },
      emptyHint: { fontSize: '11.5px', lineHeight: '17px', color: 'var(--dsw-alias-label-secondary)' },
      detailHeading: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', padding: '2px 0 1px', fontSize: '11.5px', fontWeight: 600, letterSpacing: '.02em', color: 'var(--dsw-alias-label-secondary)' },
      detailCount: { fontSize: '10.5px', fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-tertiary)' },
      materialTitle: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12px' },
      materialTarget: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--dsw-alias-state-business-primary)', textDecoration: 'none', fontSize: '11px' },
      materialNote: { fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'normal' },
      sourceButton: { flexShrink: 0, padding: '1px 7px', background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '999px', font: 'inherit', fontSize: '10px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', transition: 'background-color .14s ease', whiteSpace: 'nowrap' },
      cellMaterialDot: { width: '4px', height: '4px', borderRadius: '1px', display: 'inline-block', background: 'var(--dsw-alias-state-business-primary)', transform: 'rotate(45deg)' },
      cellScheduleDot: { width: '4px', height: '4px', borderRadius: '50%', display: 'inline-block', background: 'transparent', border: '1px solid var(--dsw-alias-label-tertiary)', boxSizing: 'border-box' },
      matrixWrap: { display: 'flex', flexDirection: 'column', gap: '10px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', paddingRight: 2 },
      matrixCounts: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px 10px', fontSize: '11.5px', flexShrink: 0 },
      matrixCount: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: 0, border: 0, background: 'transparent', color: 'var(--dsw-alias-label-secondary)' },
      matrixSwatch: { width: '8px', height: '8px', borderRadius: '3px', flexShrink: 0 },
      matrixPlot: { position: 'relative', width: '100%', height: '300px', borderRadius: '14px', border: '1px solid var(--dsw-alias-border-l1)', overflow: 'hidden', flexShrink: 0, background: 'var(--dsw-alias-bg-layer-1)' },
      matrixQuad: { position: 'absolute', width: '50%', height: '50%', pointerEvents: 'none' },
      matrixMidV: { position: 'absolute', left: '50%', top: 0, bottom: 0, borderLeft: '1px dashed var(--dsw-alias-border-l1)', pointerEvents: 'none', zIndex: 1 },
      matrixMidH: { position: 'absolute', top: '50%', left: 0, right: 0, borderTop: '1px dashed var(--dsw-alias-border-l1)', pointerEvents: 'none', zIndex: 1 },
      matrixDot: { position: 'absolute', width: '14px', height: '14px', padding: 0, borderRadius: '50%', border: '1.5px solid', transform: 'translate(-50%, 50%)', cursor: 'pointer', boxSizing: 'border-box', zIndex: 3, transition: 'transform .14s ease, box-shadow .14s ease' },
      matrixDotActive: { boxShadow: '0 0 0 2.5px var(--dsw-alias-label-primary)' },
      matrixAxisX: { position: 'absolute', right: '8px', bottom: '4px', fontSize: '10.5px', color: 'var(--dsw-alias-label-secondary)', pointerEvents: 'none', zIndex: 2 },
      matrixAxisY: { position: 'absolute', left: '6px', top: '4px', fontSize: '10.5px', color: 'var(--dsw-alias-label-secondary)', pointerEvents: 'none', zIndex: 2 },
      matrixHint: { fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', flexShrink: 0 },
      // The matrix's picked-dot card is the same card as everywhere else; only
      // its height is pinned so plotting more dots never shrinks it.
      matrixDetail: { flexShrink: 0 },
      field: { display: 'flex', flexDirection: 'column', gap: '4px' },
      fieldLabel: { fontSize: '11px', fontWeight: 500, color: 'var(--dsw-alias-label-tertiary)' },
      input: { width: '100%', boxSizing: 'border-box', font: 'inherit', fontSize: '12px', padding: '6px 9px', borderRadius: '9px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit', transition: 'border-color .14s ease' },
      danger: { border: 'none', background: 'transparent', color: TONE.error, cursor: 'pointer', fontSize: '14px', lineHeight: 1 },
      // The settings surface is a full page inside the panel, not a floating
      // sheet: the header pins, the body scrolls, and the save bar stays put.
      iconButton: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', padding: 0, marginLeft: 0, background: 'transparent', border: 0, borderRadius: '999px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', outlineOffset: '1px', transition: 'background-color .14s ease, color .14s ease' },
      iconButtonActive: { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)' },
      settingsPage: { display: 'flex', flexDirection: 'column', gap: '12px', flex: '1 1 auto', minHeight: 0, minWidth: 0 },
      settingsBody: { display: 'flex', flexDirection: 'column', gap: '12px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', paddingRight: 2 },
      settingsSection: { display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', borderRadius: '12px', border: '1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 60%, transparent)', background: 'var(--dsw-alias-bg-layer-2)' },
      settingsSectionTitle: { fontSize: '11px', fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: 'var(--dsw-alias-label-secondary)' },
      settingsHint: { fontSize: '10.5px', lineHeight: '15px', color: 'var(--dsw-alias-label-tertiary)' },
      settingsSubhead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)' },
      settingsActions: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', flexShrink: 0 },
      colorGroup: { display: 'flex', flexDirection: 'column', gap: '5px', paddingTop: '4px' },
      colorRow: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 },
      colorSwatch: { flexShrink: 0, width: '16px', height: '16px', borderRadius: '5px', border: '1px solid var(--dsw-alias-border-l2)' },
      colorLabel: { flex: '1 1 auto', minWidth: 0, fontSize: '11.5px', color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      colorSelect: { flexShrink: 0, maxWidth: '128px', font: 'inherit', fontSize: '10.5px', lineHeight: '16px', padding: '3px 6px', borderRadius: '7px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)' },
      colorPicker: { flexShrink: 0, width: '24px', height: '22px', padding: 0, border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '6px', background: 'transparent', cursor: 'pointer' },
      switchRow: { display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '7px 0', borderTop: '1px solid var(--dsw-alias-border-l1)', cursor: 'pointer' },
      switchText: { display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 },
      switchLabel: { fontSize: '12px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      goalCard: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', padding: '10px', borderRadius: '10px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)' },
      goalCardHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', gridColumn: '1 / -1' },
      goalBarHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' },
      goalBarTrack: { height: '6px', borderRadius: '999px', background: 'var(--dsw-alias-bg-layer-2)', overflow: 'hidden' },
      goalBarFill: { height: '100%', borderRadius: '999px', background: 'var(--dsw-alias-state-business-primary)' },
      goalSpan: { gridColumn: '1 / -1' },
      scoreGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px' },
      dataRow: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 },
      mono: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', direction: 'rtl', textAlign: 'left', fontSize: '10.5px', fontFamily: 'var(--dsw-font-markdown-code-font-family, ui-monospace, monospace)', color: 'var(--dsw-alias-label-secondary)' },
      primary: { font: 'inherit', fontSize: '12px', fontWeight: 600, padding: '6px 14px', borderRadius: '999px', border: '1px solid transparent', background: 'var(--dsw-alias-state-business-primary)', color: 'var(--dsw-alias-label-on-color, #fff)', cursor: 'pointer', transition: 'opacity .14s ease, transform .14s ease', lineHeight: '1.3', whiteSpace: 'nowrap' },
      secondary: { font: 'inherit', fontSize: '12px', fontWeight: 500, padding: '6px 14px', borderRadius: '999px', border: '1px solid var(--dsw-alias-border-l1)', background: 'transparent', color: 'inherit', cursor: 'pointer', transition: 'background-color .14s ease', lineHeight: '1.3', whiteSpace: 'nowrap' },
      matrixQuadPill: { fontSize: '10.5px', padding: '1px 8px', borderRadius: '999px', border: '1px solid var(--dsw-alias-border-l1)' },
      weekTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexShrink: 0, padding: '0 2px 4px' },
      weekRange: { fontSize: '12.5px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
      weekGrid: { display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', scrollbarGutter: 'stable', paddingRight: 2 },
      weekHead: { display: 'flex', alignItems: 'flex-end', flexShrink: 0, borderBottom: '1px solid var(--dsw-alias-border-l1)', paddingBottom: '4px' },
      weekGutterCell: { width: '32px', flexShrink: 0, fontSize: '10px', lineHeight: '12px', color: 'var(--dsw-alias-label-tertiary)', textAlign: 'right', paddingRight: '4px' },
      weekHeadDay: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px', padding: '2px 0', border: 0, borderBottom: '2px solid transparent', background: 'transparent', font: 'inherit', cursor: 'pointer', borderRadius: '8px 8px 0 0', transition: 'background-color .14s ease' },
      weekHeadToday: { background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent)', borderBottomColor: 'var(--dsw-alias-state-business-primary)' },
      weekHeadName: { fontSize: '11px', lineHeight: '13px', color: 'var(--dsw-alias-label-secondary)' },
      weekHeadHoliday: { fontSize: '9px', lineHeight: '11px', color: 'var(--dsw-alias-state-error-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' },
      weekHeadMonth: { fontSize: '10px', lineHeight: '12px', color: 'var(--dsw-alias-label-secondary)' },
      weekHeadNum: { fontSize: '13px', lineHeight: '16px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-primary)' },
      weekNo: { fontSize: '11px', fontWeight: 600, color: 'var(--dsw-alias-state-business-primary)', whiteSpace: 'nowrap' },
      weekAllDay: { display: 'flex', alignItems: 'flex-start', flexShrink: 0, gap: '6px', paddingBottom: '4px', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      weekAllDayCell: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1px', padding: '0 1px' },
      // All-day entries and timed deadlines span the whole week: seven 40px columns cannot hold a title.
      weekBandLabel: { width: '32px', flexShrink: 0, fontSize: '10px', lineHeight: '16px', color: 'var(--dsw-alias-label-tertiary)', textAlign: 'right', paddingRight: '4px' },
      weekBandItems: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px', flex: '1 1 auto', minWidth: 0 },
      weekBandDay: { fontWeight: 700, opacity: 0.75, marginRight: '4px' },
      weekAllDayChip: { fontSize: '10px', lineHeight: '15px', padding: '0 6px', borderRadius: '999px', background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l1)', color: 'var(--dsw-alias-label-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      weekDeadlineBand: { display: 'flex', alignItems: 'stretch', flexShrink: 0, gap: 0, paddingBottom: '2px', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      weekDeadlineLine: { position: 'absolute', left: '4px', right: '4px', borderTop: '1px dashed var(--dsw-alias-state-error-primary)', zIndex: 4, pointerEvents: 'none' },
      weekDeadlineLabel: { position: 'absolute', right: 0, top: '-10px', fontSize: '9px', lineHeight: '10px', padding: '0 4px', borderRadius: '4px', background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-state-error-primary)', color: 'var(--dsw-alias-state-error-primary)', whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' },
      weekCanvas: { position: 'relative', flexShrink: 0, marginTop: '2px' },
      weekHourLabel: { position: 'absolute', left: 0, width: '30px', paddingRight: '4px', textAlign: 'right', fontSize: '10px', lineHeight: '11px', color: 'var(--dsw-alias-label-tertiary)', fontVariantNumeric: 'tabular-nums', transform: 'translateY(-50%)' },
      weekLine: { position: 'absolute', left: '32px', right: 0, borderTop: '1px solid var(--dsw-alias-border-l1)', pointerEvents: 'none' },
      weekLineHalf: { position: 'absolute', left: '32px', right: 0, borderTop: '1px dashed var(--dsw-alias-border-l1)', opacity: 0.45, pointerEvents: 'none' },
      weekColumns: { position: 'absolute', left: '32px', right: 0, top: 0, bottom: 0, display: 'flex' },
      weekColumn: { position: 'relative', flex: '1 1 0', minWidth: 0, borderLeft: '1px solid var(--dsw-alias-border-l1)' },
      weekColumnToday: { background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 5%, transparent)' },
      weekBlock: { position: 'absolute', display: 'flex', flexDirection: 'column', padding: '3px 5px', borderRadius: '7px', background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 70%, transparent)', borderLeftWidth: '3px', borderLeftStyle: 'solid', overflow: 'hidden', boxSizing: 'border-box', lineHeight: 1.18, boxShadow: '0 1px 2px rgba(0,0,0,0.04)' },
      weekBlockTitle: { fontSize: '10.5px', fontWeight: 600, whiteSpace: 'normal', overflow: 'hidden', color: 'var(--dsw-alias-label-primary)' },
      weekBlockTime: { fontSize: '10px', color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', marginTop: '1px' },
      weekBlockPlace: { fontSize: '10px', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'normal', overflow: 'hidden' },
      // The year view is navigation, not a second calendar: twelve bare month
      // labels in three tight rows, one small dot when a month has anything on
      // it. It has to read as a zoomed-out version of the month, not as a new
      // panel that happens to be full of boxes.
      yearMonths: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '4px', flex: '0 0 auto', minHeight: '184px', alignContent: 'space-between' },
      yearCell: { position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '7px 2px 8px', border: '1px solid transparent', borderRadius: '10px', background: 'transparent', font: 'inherit', fontSize: '12px', fontWeight: 600, lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums', cursor: 'pointer', outlineOffset: '-1px', transition: 'background-color .14s ease, color .14s ease, border-color .14s ease' },
      yearCellActive: { background: 'var(--dsw-alias-state-business-primary)', borderColor: 'var(--dsw-alias-state-business-primary)', color: 'var(--dsw-alias-label-on-color)' },
      yearCellNow: { borderColor: 'var(--dsw-alias-state-business-primary)', color: 'var(--dsw-alias-state-business-primary)' },
      yearBusyDot: { position: 'absolute', left: '50%', bottom: '2px', width: '3px', height: '3px', marginLeft: '-1.5px', borderRadius: '50%', background: 'currentColor', opacity: 0.55, pointerEvents: 'none' },
      yearMonth: { fontSize: '12px', fontWeight: 600, fontVariantNumeric: 'tabular-nums' },
      courseTime: { flexShrink: 0, fontVariantNumeric: 'tabular-nums', fontSize: '10.5px', color: 'var(--dsw-alias-label-secondary)' },
      detailBack: { padding: '3px 10px', background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '999px', font: 'inherit', fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', transition: 'background-color .14s ease', whiteSpace: 'nowrap' },
      // Task editor: the same full-page pattern as settings — pinned head,
      // scrolling body, pinned save bar.
      editorBody: { display: 'flex', flexDirection: 'column', gap: '10px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', paddingRight: 2 },
      editorGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' },
      editorSpan: { gridColumn: '1 / -1' },
      editorSection: { display: 'flex', flexDirection: 'column', gap: '6px', padding: '11px 12px', borderRadius: '12px', border: '1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 60%, transparent)', background: 'var(--dsw-alias-bg-layer-2)' },
      editorSectionTitle: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', fontSize: '11px', fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: 'var(--dsw-alias-label-secondary)' },
      editorRow: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 },
      editorCheck: { width: '14px', height: '14px', flexShrink: 0, margin: 0, accentColor: 'var(--dsw-alias-state-business-primary)' },
      editorCheckText: { flex: '1 1 auto', minWidth: 0 },
      editorDate: { width: '116px', flexShrink: 0, boxSizing: 'border-box', font: 'inherit', fontSize: '11px', padding: '4px 6px', borderRadius: '7px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit' },
      editorMini: { padding: '2px 9px', background: 'transparent', border: '1px dashed var(--dsw-alias-border-l1)', borderRadius: '999px', font: 'inherit', fontSize: '10.5px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', alignSelf: 'flex-start', whiteSpace: 'nowrap' },
      editorBar: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', flexShrink: 0, paddingTop: '4px' },
      editorNotice: { fontSize: '10.5px', color: 'var(--dsw-alias-state-success-primary)' },
      editorError: { fontSize: '10.5px', color: TONE.error },
      editorProgress: { margin: 0, padding: '8px 10px', borderRadius: '10px', background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-border-l1)', fontSize: '10.5px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'pre-wrap', maxHeight: '120px', overflowY: 'auto' },
      // Inline resource preview: its own bounded scroller, like editorProgress.
      resourcePreviewText: { margin: 0, maxHeight: '320px', overflowY: 'auto', fontSize: '11px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' },
      // Task board: read-first summary; editing is one action among several.
      boardDetail: { margin: 0, fontSize: '11.5px', lineHeight: '17px', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'pre-wrap' },
      boardMeta: { display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' },
      boardActions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', flexShrink: 0 },
      boardMiniTrack: { position: 'relative', height: '26px', margin: '2px 8px 4px' },
      boardResRow: { display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 0', borderTop: '1px solid var(--dsw-alias-border-l1)' },
      boardResTarget: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--dsw-alias-state-business-primary)', textDecoration: 'none', fontSize: '11.5px' },
      boardResKind: { fontSize: '9.5px', padding: '0 6px', borderRadius: '999px', background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-border-l1)', color: 'var(--dsw-alias-label-tertiary)', flexShrink: 0 },
      // Timeline: one lane per task, time running left → right, in the spirit
      // of a railway departure board. The name rail pins while the canvas
      // scrolls; bars carry their milestones as diamonds and the deadline as a
      // flag, so a plan reads without opening a single task.
      tvRoot: { display: 'flex', flexDirection: 'column', gap: '10px', flex: '1 1 auto', minHeight: 0 },
      tvToolbar: { display: 'flex', alignItems: 'center', gap: '8px', rowGap: '7px', flexWrap: 'wrap', flexShrink: 0 },
      tvNav: { display: 'inline-flex', alignItems: 'center', gap: '2px', padding: '3px', borderRadius: '10px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', flexShrink: 0 },
      tvNavBtn: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '26px', height: '26px', padding: 0, border: 0, borderRadius: '7px', background: 'transparent', color: 'var(--dsw-alias-label-secondary)', font: 'inherit', fontSize: '17px', lineHeight: 1, cursor: 'pointer', outlineOffset: '1px', transition: 'background-color .14s ease, color .14s ease' },
      tvNavBtnDisabled: { opacity: 0.35, cursor: 'default' },
      tvTodayBtn: { height: '26px', padding: '0 10px', border: 0, borderRadius: '7px', background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent)', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: '11.5px', fontWeight: 650, lineHeight: 1, cursor: 'pointer', whiteSpace: 'nowrap', transition: 'background-color .14s ease, color .14s ease' },
      tvRange: { fontSize: '12px', fontWeight: 650, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', padding: '0 3px', letterSpacing: '-.01em' },
      tvTools: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' },
      tvViewport: { overflow: 'auto', maxHeight: '520px', flex: '1 1 auto', minHeight: '180px', border: '1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 85%, transparent)', borderRadius: '14px', background: 'var(--dsw-alias-bg-layer-1)', overscrollBehavior: 'contain' },
      tvBoard: { position: 'relative', display: 'flex', flexDirection: 'column', minWidth: 'max-content' },
      tvGrid: { position: 'absolute', top: 0, bottom: 0, pointerEvents: 'none', zIndex: 0 },
      tvWeekend: { position: 'absolute', top: 0, bottom: 0, background: 'color-mix(in srgb, var(--dsw-alias-label-tertiary) 6%, transparent)' },
      tvDayLine: { position: 'absolute', top: 0, bottom: 0, width: '1px', background: 'var(--dsw-alias-border-l1)', opacity: 0.25 },
      tvWeekLine: { position: 'absolute', top: 0, bottom: 0, width: '1px', background: 'var(--dsw-alias-border-l1)', opacity: 0.75 },
      tvMonthLine: { position: 'absolute', top: 0, bottom: 0, width: '1px', background: 'var(--dsw-alias-border-l2)' },
      tvTodayBand: { position: 'absolute', top: 0, bottom: 0, background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent)' },
      tvTodayLine: { position: 'absolute', top: 0, bottom: 0, width: '2px', marginLeft: '-1px', background: 'var(--dsw-alias-state-business-primary)', opacity: 0.85 },
      tvHeadRow: { position: 'sticky', top: 0, zIndex: 4, display: 'flex', alignItems: 'stretch', flexShrink: 0, background: 'var(--dsw-alias-bg-layer-1)', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      tvRailHead: { position: 'sticky', left: 0, zIndex: 5, display: 'flex', alignItems: 'center', flexShrink: 0, boxSizing: 'border-box', padding: '0 12px', background: 'var(--dsw-alias-bg-layer-1)', borderRight: '1px solid var(--dsw-alias-border-l1)', fontSize: '11px', fontWeight: 650, color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap', overflow: 'hidden' },
      tvRailHeadCount: { marginLeft: 'auto', paddingLeft: '8px', color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums' },
      tvAxis: { position: 'relative', flexShrink: 0, height: '52px' },
      tvMonth: { position: 'absolute', top: 0, height: '22px', padding: '4px 8px 0', borderLeft: '1px solid var(--dsw-alias-border-l1)', fontSize: '11.5px', fontWeight: 650, color: 'var(--dsw-alias-label-primary)', whiteSpace: 'nowrap', overflow: 'hidden', boxSizing: 'border-box' },
      tvTick: { position: 'absolute', bottom: '2px', width: '1px', height: '4px', background: 'var(--dsw-alias-border-l2)' },
      tvTickMajor: { height: '8px', background: 'var(--dsw-alias-border-l2)' },
      tvTickLabel: { position: 'absolute', bottom: '6px', padding: '0 2px', fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', transform: 'translateX(-50%)' },
      tvTickDay: { fontSize: '11.5px', fontWeight: 550, color: 'var(--dsw-alias-label-primary)' },
      tvTickLabelToday: { bottom: '5px', padding: '0 5px', borderRadius: '999px', border: '1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent)', background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, var(--dsw-alias-bg-layer-1))', color: 'var(--dsw-alias-label-primary)', fontWeight: 700, lineHeight: '16px' },
      tvTickWeekday: { position: 'absolute', bottom: '24px', fontSize: '11px', lineHeight: '14px', color: 'var(--dsw-alias-label-secondary)', transform: 'translateX(-50%)', whiteSpace: 'nowrap' },
      tvTickWeekdayToday: { color: 'var(--dsw-alias-label-primary)', fontWeight: 700 },
      tvTodayCap: { position: 'absolute', top: '1px', width: 0, height: 0, marginLeft: '-4px', borderLeft: '4px solid transparent', borderRight: '4px solid transparent', borderTop: '5px solid var(--dsw-alias-state-business-primary)' },
      tvRows: { position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column' },
      tvTrack: { display: 'flex', flexDirection: 'column' },
      tvRow: { display: 'flex', alignItems: 'stretch', flexShrink: 0, minHeight: '46px', cursor: 'pointer', borderBottom: '1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 45%, transparent)', transition: 'background-color .14s ease' },
      tvRowExpanded: { background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 5%, transparent)' },
      tvRail: { position: 'sticky', left: 0, zIndex: 2, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '2px', flexShrink: 0, padding: '6px 10px 6px 12px', minWidth: 0, background: 'var(--dsw-alias-bg-layer-1)', borderRight: '1px solid var(--dsw-alias-border-l1)', boxSizing: 'border-box' },
      tvRailTop: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 },
      tvRailDot: { width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0, boxShadow: '0 0 0 3px var(--dsw-alias-bg-layer-1)' },
      tvRailBranch: { flexShrink: 0, fontSize: '11px', lineHeight: '14px', color: 'var(--dsw-alias-label-secondary)' },
      tvRailTitle: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12px', fontWeight: 650, lineHeight: '17px', color: 'var(--dsw-alias-label-primary)' },
      tvRailTitleChild: { fontSize: '11.5px', fontWeight: 550, color: 'var(--dsw-alias-label-secondary)' },
      tvRailTitleOverdue: { color: 'var(--dsw-alias-label-primary)', fontWeight: 700 },
      tvRailCount: { flexShrink: 0, padding: '0 5px', borderRadius: '999px', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)', fontSize: '11px', lineHeight: '16px', fontVariantNumeric: 'tabular-nums' },
      tvRailMeta: { display: 'flex', alignItems: 'center', gap: '6px', paddingLeft: '14px', fontSize: '11px', lineHeight: '15px', color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
      tvLane: { position: 'relative', flexShrink: 0, minHeight: '46px' },
      tvGroupRule: { position: 'absolute', top: '21px', height: '3px', borderRadius: '999px', background: 'color-mix(in srgb, var(--dsw-alias-border-l2) 85%, transparent)', opacity: 0.9 },
      tvGroupCap: { position: 'absolute', top: '16px', width: '2px', height: '13px', background: 'var(--dsw-alias-border-l2)' },
      tvBar: { position: 'absolute', top: '17px', height: '12px', borderRadius: '999px', border: '1px solid', boxSizing: 'border-box', overflow: 'hidden' },
      tvBarFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: '999px', opacity: 0.95 },
      tvBarClip: { position: 'absolute', top: '18px', width: 0, height: 0, borderTop: '5px solid transparent', borderBottom: '5px solid transparent', zIndex: 3 },
      tvNode: { position: 'absolute', top: '15px', width: '10px', height: '10px', marginLeft: '-5px', transform: 'rotate(45deg)', border: '1.5px solid', boxSizing: 'border-box', zIndex: 3 },
      tvBlockNode: { position: 'absolute', top: '19px', width: '8px', height: '8px', marginLeft: '-4px', borderRadius: '50%', border: '1px solid', boxSizing: 'border-box', zIndex: 3, opacity: 0.9 },
      tvDeadline: { position: 'absolute', top: '8px', bottom: '8px', width: '2px', marginLeft: '-1px', background: 'var(--dsw-alias-state-error-primary)', opacity: 0.85, zIndex: 2 },
      tvDeadlineFlag: { position: 'absolute', top: '7px', marginLeft: '2px', width: 0, height: 0, borderTop: '5px solid transparent', borderBottom: '5px solid transparent', borderLeft: '7px solid var(--dsw-alias-state-error-primary)', zIndex: 4, opacity: 0.9 },
      tvDetail: { display: 'flex', flexDirection: 'column', gap: '4px', padding: '10px 12px 12px', borderTop: '1px dashed var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)', maxHeight: '220px', overflow: 'auto' },
      tvDetailHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' },
      tvDetailLine: { display: 'grid', gridTemplateColumns: '88px 70px minmax(0,1fr)', alignItems: 'center', gap: '8px', padding: '2px 0', fontSize: '11.5px', lineHeight: '18px', color: 'var(--dsw-alias-label-primary)' },
      tvDetailDate: { fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap' },
      tvKindChip: { fontSize: '11px', lineHeight: '16px', padding: '0 6px', borderRadius: '5px', background: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 9%, transparent)', color: 'var(--dsw-alias-label-primary)', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      tvDetailLabel: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      tvOpenTask: { padding: '2px 10px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '7px', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: '11px', lineHeight: '18px', cursor: 'pointer', whiteSpace: 'nowrap' },
      tvEmpty: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', padding: '30px 12px 32px', textAlign: 'center', fontSize: '12.5px', lineHeight: '19px', color: 'var(--dsw-alias-label-primary)' },
      tvEmptyHint: { fontSize: '11.5px', lineHeight: '17px', color: 'var(--dsw-alias-label-secondary)' },
      tvEmptyAction: { marginTop: '5px', padding: '4px 12px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: '11px', lineHeight: '18px', cursor: 'pointer' },
      tvLegend: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 14px', flexShrink: 0, fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', padding: '0 2px' },
      tvLegendItem: { display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' },
      tvLegendDiamond: { width: '7px', height: '7px', border: '1.5px solid var(--dsw-alias-state-business-primary)', transform: 'rotate(45deg)', boxSizing: 'border-box' },
      tvLegendFlag: { width: 0, height: 0, borderTop: '4px solid transparent', borderBottom: '4px solid transparent', borderLeft: '6px solid var(--dsw-alias-state-error-primary)' },
      tvLegendDot: { width: '6px', height: '6px', borderRadius: '50%', border: '1px solid var(--dsw-alias-state-business-primary)', boxSizing: 'border-box' },
      tvLegendLine: { width: '11px', height: '2px', background: 'var(--dsw-alias-state-business-primary)' },
      tvAxisBrush: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 7, cursor: 'crosshair' },
      tvBrush: { position: 'absolute', top: 0, bottom: 0, zIndex: 6, pointerEvents: 'none', background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 16%, transparent)', borderLeft: '1px solid var(--dsw-alias-state-business-primary)', borderRight: '1px solid var(--dsw-alias-state-business-primary)' },
      tvZoomDisabled: { opacity: 0.35, cursor: 'default' },
      tvMerged: { position: 'relative', display: 'flex', flexDirection: 'column', minWidth: 0, padding: '6px 0 10px' },
      tvMergedSpine: { position: 'absolute', top: 0, bottom: 0, left: '80px', width: '1px', background: 'var(--dsw-alias-border-l1)', pointerEvents: 'none' },
      tvMergedMonth: { padding: '9px 12px 5px 96px', fontSize: '12px', lineHeight: '18px', fontWeight: 650, color: 'var(--dsw-alias-label-primary)' },
      tvMergedToday: { display: 'flex', alignItems: 'center', gap: '8px', margin: '4px 0', padding: '5px 12px 5px 96px', background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 5%, transparent)', fontSize: '11px', lineHeight: '16px', fontWeight: 650, color: 'var(--dsw-alias-label-primary)' },
      tvMergedTodayLine: { flex: '1 1 auto', height: '1px', background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent)' },
      tvMergedRow: { display: 'grid', gridTemplateColumns: '64px 16px minmax(0,1fr)', alignItems: 'start', gap: '8px', minHeight: '52px', padding: '7px 12px 7px 0', border: 0, background: 'transparent', color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer', transition: 'background-color .14s ease' },
      tvMergedRowToday: { background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 4%, transparent)' },
      tvMergedDate: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', paddingTop: '1px', textAlign: 'right', fontSize: '11.5px', lineHeight: '17px', color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
      tvMergedWeekday: { fontSize: '11px', lineHeight: '14px', color: 'var(--dsw-alias-label-secondary)' },
      tvMergedDot: { width: '9px', height: '9px', borderRadius: '50%', marginTop: '6px', justifySelf: 'center', zIndex: 1, boxShadow: '0 0 0 3px var(--dsw-alias-bg-layer-1)' },
      tvMergedDiamond: { width: '9px', height: '9px', marginTop: '6px', justifySelf: 'center', zIndex: 1, transform: 'rotate(45deg)', border: '1.5px solid', boxSizing: 'border-box', boxShadow: '0 0 0 2px var(--dsw-alias-bg-layer-1)' },
      tvMergedDeadlineMark: { width: 0, height: 0, marginTop: '6px', marginLeft: '4px', justifySelf: 'center', zIndex: 1, borderTop: '5px solid transparent', borderBottom: '5px solid transparent', borderLeft: '9px solid var(--dsw-alias-state-error-primary)' },
      tvMergedBody: { display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 },
      tvMergedTitle: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12.5px', lineHeight: '18px', fontWeight: 650, color: 'var(--dsw-alias-label-primary)' },
      tvMergedTitleChild: { color: 'var(--dsw-alias-label-secondary)' },
      tvMergedMeta: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 6px', minWidth: 0, fontSize: '11px', lineHeight: '17px', color: 'var(--dsw-alias-label-secondary)' },
      tvMergedLabel: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      tvMergedHint: { marginRight: 'auto' },

      // The agenda is the default reading of the same tracks: a date spine with
      // one row per event, and the range-only tasks compressed into a band at
      // the bottom. A track that is only a range has no moment to place, so
      // giving it a full event row was the bug, not the layout.
      tvAgenda: { display: 'flex', flexDirection: 'column', minWidth: 0, padding: '2px 0 12px' },
      tvAgWeek: { display: 'flex', alignItems: 'center', gap: '8px', padding: '14px 12px 4px', fontSize: '11px', lineHeight: '15px', fontWeight: 650, color: 'var(--dsw-alias-label-secondary)' },
      tvAgWeekRule: { flex: '1 1 auto', height: '1px', background: 'var(--dsw-alias-border-l1)', opacity: 0.7 },
      tvAgWeekNow: { color: 'var(--dsw-alias-label-primary)' },
      tvAgRow: { display: 'grid', gridTemplateColumns: '48px minmax(0,1fr)', gap: '10px', alignItems: 'start', padding: '6px 12px 6px 10px', borderLeft: '2px solid transparent', borderRadius: '0 8px 8px 0', transition: 'background-color .14s ease' },
      tvAgRowToday: { background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 6%, transparent)', borderLeftColor: 'var(--dsw-alias-state-business-primary)' },
      tvAgRowPast: { opacity: 0.55 },
      tvAgDate: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', paddingTop: '1px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
      tvAgDay: { fontSize: '12.5px', lineHeight: '17px', fontWeight: 700, color: 'var(--dsw-alias-label-primary)' },
      tvAgDayToday: { color: 'var(--dsw-alias-state-business-primary)' },
      tvAgWeekday: { fontSize: '10px', lineHeight: '14px', color: 'var(--dsw-alias-label-secondary)' },
      tvAgBody: { display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 },
      tvAgTitle: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, fontSize: '12.5px', lineHeight: '18px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      tvAgTitleText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      tvAgTitleDone: { color: 'var(--dsw-alias-label-secondary)', textDecoration: 'line-through' },
      tvAgDot: { flexShrink: 0, width: '7px', height: '7px', borderRadius: '50%' },
      tvAgMeta: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 6px', minWidth: 0, fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)' },
      tvAgLabel: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      tvAgChip: { flexShrink: 0, padding: '0 5px', borderRadius: '4px', fontSize: '10px', lineHeight: '15px', background: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 11%, transparent)', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap' },
      tvAgChipDue: { background: 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 15%, transparent)', color: 'var(--dsw-alias-state-error-primary)' },
      tvAgRight: { marginLeft: 'auto', flexShrink: 0, paddingLeft: '8px', fontSize: '10.5px', lineHeight: '16px', fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap' },
      tvAgRightWarn: { color: 'var(--dsw-alias-state-warn-primary)' },
      tvAgGap: { padding: '7px 12px 7px 70px', fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', opacity: 0.75 },
      tvAgSpans: { marginTop: '6px', paddingTop: '10px', borderTop: '1px solid var(--dsw-alias-border-l1)' },
      tvAgSpansTitle: { padding: '0 12px 6px', fontSize: '10.5px', lineHeight: '15px', fontWeight: 650, color: 'var(--dsw-alias-label-secondary)' },
      tvAgSpan: { display: 'grid', gridTemplateColumns: '48px minmax(0,1fr)', gap: '10px', alignItems: 'center', padding: '5px 12px 5px 10px' },
      tvAgSpanBody: { display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 },
      tvAgSpanTop: { display: 'flex', alignItems: 'baseline', gap: '7px', minWidth: 0 },
      tvAgSpanName: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12px', lineHeight: '17px', fontWeight: 550, color: 'var(--dsw-alias-label-primary)' },
      tvAgSpanTrack: { position: 'relative', height: '3px', borderRadius: '2px', background: 'color-mix(in srgb, var(--dsw-alias-label-tertiary) 20%, transparent)', overflow: 'hidden' },
      tvAgSpanFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: '2px', opacity: 0.75 },
      tvAgSpanNow: { position: 'absolute', top: '-2px', bottom: '-2px', width: '1.5px', background: 'var(--dsw-alias-state-business-primary)' },
    };

    // ===== § floating ==========================================================
    // the floating window: bounds, persistence and its icons
    // =====================================================================

    const LAYOUT_KEY = 'dsh-lanes:floating-layout';
    // Keys written before the rename, read once so a saved window position
    // survives the upgrade instead of snapping back to the centre.
    const LEGACY_LAYOUT_KEYS = [
      'dsh-lanes:floating-position',
      'dsh-rails:floating-layout',
      'dsh-rails:floating-position',
    ];
    const WINDOW_WIDTH = 360;
    const WINDOW_HEIGHT = 420;
    const MIN_WIDTH = 240;
    const MIN_HEIGHT = 180;
    const WINDOW_MARGIN = 12;

    function clampLayout(layout) {
      const maxWidth = Math.max(MIN_WIDTH, window.innerWidth - 2 * WINDOW_MARGIN);
      const maxHeight = Math.max(MIN_HEIGHT, window.innerHeight - 2 * WINDOW_MARGIN);
      const width = Math.min(maxWidth, Math.max(MIN_WIDTH, Number.isFinite(layout.width) ? layout.width : WINDOW_WIDTH));
      const height = Math.min(maxHeight, Math.max(MIN_HEIGHT, Number.isFinite(layout.height) ? layout.height : WINDOW_HEIGHT));
      const maxX = Math.max(WINDOW_MARGIN, window.innerWidth - width - WINDOW_MARGIN);
      const maxY = Math.max(WINDOW_MARGIN, window.innerHeight - height - WINDOW_MARGIN);
      return {
        x: Math.min(maxX, Math.max(WINDOW_MARGIN, layout.x)),
        y: Math.min(maxY, Math.max(WINDOW_MARGIN, layout.y)),
        width,
        height,
      };
    }

    function initialLayout() {
      const fallback = { x: (window.innerWidth - Math.min(WINDOW_WIDTH, window.innerWidth)) / 2, y: (window.innerHeight - Math.min(WINDOW_HEIGHT, window.innerHeight)) / 2, width: WINDOW_WIDTH, height: WINDOW_HEIGHT };
      for (const key of [LAYOUT_KEY, ...LEGACY_LAYOUT_KEYS]) {
        try {
          const stored = JSON.parse(window.localStorage.getItem(key));
          if (stored && Number.isFinite(stored.x) && Number.isFinite(stored.y)) return clampLayout({ ...fallback, ...stored });
        } catch {}
      }
      return clampLayout(fallback);
    }

    function saveLayout(layout) {
      try {
        window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
      } catch {}
    }

    function BookIcon({ size = 16 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M12 6c-2.4-1.5-5.3-1.8-9-1v13c3.7-.8 6.6-.5 9 1 2.4-1.5 5.3-1.8 9-1V5c-3.7-.8-6.6-.5-9 1Z' }),
        h('path', { d: 'M12 6v13' }));
    }

    // Settings entry: a bare gear, not a tab. It sits at the end of the tab row
    // and carries no label, so the row still reads as four views plus one action.
    function GearIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('circle', { cx: 12, cy: 12, r: 3 }),
        h('path', { d: 'M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z' }));
    }

    // One icon language for the toolbar: stroked 24-grid SVGs at the gear's size
    // and weight. The emoji glyphs they replace (⚡, ◷) render differently on
    // every platform and at a different optical weight than the gear.
    function PlusIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M12 5v14M5 12h14' }));
    }
    function ClockIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('circle', { cx: 12, cy: 12, r: 9 }),
        h('path', { d: 'M12 7v5l3 2' }));
    }

    // ===== § state =============================================================
    // the module-level stores and their subscribe hooks
    // =====================================================================

    const ledgerResources = new Map();
    const floatingListeners = new Set();
    let floatingRequest = null;
    let floatingRequestSequence = 0;

    function updateFloatingRequest(request) {
      floatingRequest = request;
      for (const listener of floatingListeners) {
        try {
          listener(request);
        } catch {}
      }
    }

    function useFloatingRequest() {
      const [request, setRequest] = React.useState(floatingRequest);
      React.useEffect(() => {
        floatingListeners.add(setRequest);
        return () => floatingListeners.delete(setRequest);
      }, []);
      return request;
    }

    const foregroundListeners = new Set();
    let foregroundSessionId = null;

    function publishForegroundSession(sessionId) {
      const next = typeof sessionId === 'string' && sessionId.length > 0 ? sessionId : null;
      if (next === foregroundSessionId) return;
      foregroundSessionId = next;
      for (const listener of foregroundListeners) {
        try {
          listener(next);
        } catch {}
      }
    }

    function useForegroundSession() {
      const [sessionId, setSessionId] = React.useState(foregroundSessionId);
      React.useEffect(() => {
        foregroundListeners.add(setSessionId);
        setSessionId(foregroundSessionId);
        return () => foregroundListeners.delete(setSessionId);
      }, []);
      return sessionId;
    }

    // ===== § ledger ============================================================
    // the ledger resource: fetch, cache, retry, and useLedger()
    // =====================================================================

    const RETRY_START_MS = 1000;
    const RETRY_MAX_MS = 10000;

    function getLedgerResource(sessionId) {
      const key = typeof sessionId === 'string' ? sessionId : '';
      const existing = ledgerResources.get(key);
      if (existing) return existing;

      const resource = {
        key,
        sessionId,
        state: key ? { phase: 'loading' } : { phase: 'ready', data: { kind: 'no-session' } },
        listeners: new Set(),
        references: 0,
        timer: null,
        controller: null,
        inFlight: false,
        requestToken: 0,
        disposed: false,
        lastData: null,
        retryTimer: null,
        retryDelay: RETRY_START_MS,
      };

      const publish = (state) => {
        if (state.phase === 'ready') resource.lastData = state.data;
        resource.state = { ...state, at: Date.now() };
        for (const listener of resource.listeners) {
          try {
            listener(resource.state);
          } catch {}
        }
      };

      const clearRetry = () => {
        if (resource.retryTimer === null) return;
        clearTimeout(resource.retryTimer);
        resource.retryTimer = null;
      };

      const scheduleRetry = () => {
        if (resource.disposed || resource.references === 0 || resource.retryTimer !== null) return;
        const delay = resource.retryDelay;
        resource.retryDelay = Math.min(resource.retryDelay * 2, RETRY_MAX_MS);
        resource.retryTimer = setTimeout(() => {
          resource.retryTimer = null;
          void read();
        }, delay);
      };

      const read = async () => {
        if (!key || resource.inFlight || resource.references === 0 || resource.disposed) return;
        resource.inFlight = true;
        const token = ++resource.requestToken;
        const controller = new AbortController();
        resource.controller = controller;
        try {
          const data = await load(resource.sessionId, controller.signal);
          if (!resource.disposed && resource.requestToken === token) {
            resource.retryDelay = RETRY_START_MS;
            clearRetry();
            publish({ phase: 'ready', data });
          }
        } catch (error) {
          if (!resource.disposed && resource.requestToken === token && error?.name !== 'AbortError') {
            publish({
              phase: 'error',
              message: String(error?.message ?? error),
              stale: resource.lastData !== null,
              data: resource.lastData,
            });
            scheduleRetry();
          }
        } finally {
          if (resource.requestToken === token) {
            resource.controller = null;
            resource.inFlight = false;
          }
        }
      };

      resource.refresh = () => {
        void read();
      };
      resource.onReconnect = () => {
        void read();
      };
      resource.onVisibility = () => {
        if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void read();
      };
      resource.subscribe = (listener) => {
        resource.listeners.add(listener);
        resource.references += 1;
        listener(resource.state);
        if (key && resource.references === 1) {
          resource.disposed = false;
          ledgerResources.set(key, resource);
          void read();
          resource.timer = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            void read();
          }, VISIBLE_REFRESH_MS);
          if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('online', resource.onReconnect);
          if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', resource.onVisibility);
        }
        return () => {
          resource.listeners.delete(listener);
          resource.references = Math.max(0, resource.references - 1);
          if (resource.references !== 0) return;
          resource.disposed = true;
          clearRetry();
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('online', resource.onReconnect);
          if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') document.removeEventListener('visibilitychange', resource.onVisibility);
          if (resource.timer !== null) clearInterval(resource.timer);
          resource.timer = null;
          resource.requestToken += 1;
          resource.controller?.abort();
          resource.controller = null;
          resource.inFlight = false;
          if (ledgerResources.get(key) === resource) ledgerResources.delete(key);
        };
      };

      ledgerResources.set(key, resource);
      return resource;
    }

    function useLedger(sessionId) {
      const resource = React.useMemo(() => getLedgerResource(sessionId), [sessionId]);
      const [, setState] = React.useState(resource.state);
      const refresh = React.useCallback(() => resource.refresh(), [resource]);

      React.useEffect(() => resource.subscribe(setState), [resource]);

      React.useEffect(() => {
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
        const wake = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          resource.refresh();
        };
        window.addEventListener('focus', wake);
        window.addEventListener('pageshow', wake);
        const canWatchDocument = typeof document !== 'undefined' && typeof document.addEventListener === 'function';
        if (canWatchDocument) document.addEventListener('visibilitychange', wake);
        return () => {
          window.removeEventListener('focus', wake);
          window.removeEventListener('pageshow', wake);
          if (canWatchDocument) document.removeEventListener('visibilitychange', wake);
        };
      }, [resource]);

      return { state: resource.state, refresh };
    }

    // ===== § calendar-math =====================================================
    // pure date, lunar and layout helpers — no React, no host
    // =====================================================================

    // ---- 农历 --------------------------------------------------------------
    // The browser already carries the Chinese lunisolar calendar inside ICU
    // (`zh-CN-u-ca-chinese`), so this needs no dependency and no lookup table.
    const LUNAR_MONTHS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '腊月'];
    const LUNAR_DAYS = [
      '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
      '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
      '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
    ];
    // Zoom animation for the month <-> year switch, injected once per page so
    // every calendar reuses the same CSS instead of shipping a transition
    // library. The swap has to read as the card pulling back rather than as
    // content being replaced: the year grid settles in from slightly larger
    // (we zoomed out), the month grid from slightly smaller (we zoomed back
    // in). The selectors hang off the container attribute so the animation
    // replays exactly when that attribute flips.
    const LANES_CSS = '@keyframes lanesZoomIn{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}@keyframes lanesZoomOut{from{opacity:0;transform:scale(1.06)}to{opacity:1;transform:none}}@keyframes lanesFadeIn{from{opacity:0}to{opacity:1}}'
      + '[data-lanes-zoom="year"] [data-lanes-year-grid]{animation:lanesZoomOut .2s cubic-bezier(.2,.8,.3,1) both}'
      + '[data-lanes-zoom="month"] [data-lanes-grid-body]{animation:lanesZoomIn .18s cubic-bezier(.2,.8,.3,1) both}'
      // Material-inspired interactive states: subtle tonal hover, scale on
      // matrix dots, crisp focus rings, and quiet thin scrollbars.
      + '[data-lanes-panel] [data-lanes-card]:hover,[data-lanes-panel] [data-lanes-timeline-row]:hover{background:var(--dsw-alias-interactive-bg-hover)!important}'
      + '[data-lanes-panel] [data-lanes-timeline-row]:hover [data-lanes-timeline-rail]{background:var(--dsw-alias-interactive-bg-hover)!important}'
      + '[data-lanes-panel] [data-lanes-timeline-point]:hover{background:var(--dsw-alias-interactive-bg-hover)!important}'
      + '[data-lanes-panel] [data-lanes-toolbar] button:hover{background:var(--dsw-alias-interactive-bg-hover)!important;color:var(--dsw-alias-label-primary)!important}'
      + '[data-lanes-panel] [data-lanes-timeline-toolbar] button:not(:disabled):not([aria-pressed="true"]):hover{background:var(--dsw-alias-interactive-bg-hover)!important;color:var(--dsw-alias-label-primary)!important}'
      + '[data-lanes-panel] [data-lanes-tab][aria-pressed="true"]:hover{background:var(--dsw-alias-bg-layer-1)!important}'
      + '[data-lanes-panel] [data-lanes-matrix-dot]:hover{transform:translate(-50%,50%) scale(1.26)!important;z-index:5}'
      + '[data-lanes-panel] [data-lanes-row-accept]:hover{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 18%,transparent)!important}'
      + '[data-lanes-panel] ::-webkit-scrollbar{width:5px;height:5px}'
      + '[data-lanes-panel] ::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 35%,transparent);border-radius:999px}'
      + '[data-lanes-panel] ::-webkit-scrollbar-track{background:transparent}'
      // Inline styles cannot express :focus-visible, and several controls set only
      // outline-offset, so keyboard focus was left to the host's default. One rule
      // gives every control in the panel the same visible ring.
      + '[data-lanes-panel] :is(button,input,select,textarea,a,[role="button"]):focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}'
      + '@media (prefers-reduced-motion: reduce){[data-lanes-year-grid],[data-lanes-grid-body]{animation:none!important}[data-lanes-timeline-row],[data-lanes-timeline-toolbar] button,[data-lanes-timeline-point]{transition:none!important}}';
    function ensureLanesCss() {
      try {
        if (typeof document === 'undefined' || document.getElementById('lanes-anim')) return;
        const sheet = document.createElement('style');
        sheet.id = 'lanes-anim';
        sheet.textContent = LANES_CSS;
        document.head.appendChild(sheet);
      } catch {}
    }
    ensureLanesCss();

    const SOLAR_FESTIVALS = {
      '01-01': '元旦', '02-14': '情人节', '03-08': '妇女节', '05-01': '劳动节',
      '06-01': '儿童节', '09-10': '教师节', '10-01': '国庆节', '12-25': '圣诞节',
    };
    const LUNAR_FESTIVALS = {
      '1-1': '春节', '1-15': '元宵', '5-5': '端午', '7-7': '七夕',
      '8-15': '中秋', '9-9': '重阳', '12-8': '腊八', '12-23': '小年',
    };
    const SOLAR_TERMS = [
      '小寒', '大寒', '立春', '雨水', '惊蛰', '春分', '清明', '谷雨',
      '立夏', '小满', '芒种', '夏至', '小暑', '大暑', '立秋', '处暑',
      '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
    ];
    // 21st-century coefficients for the usual day-of-month estimate.
    const SOLAR_TERM_C = [
      5.4055, 20.12, 3.87, 18.73, 5.63, 20.646, 4.81, 20.1,
      5.52, 21.04, 5.678, 21.37, 7.108, 22.83, 7.5, 23.13,
      7.646, 23.042, 8.318, 23.438, 7.438, 22.36, 7.18, 21.94,
    ];

    let lunarFormatter = null;
    function lunarFor(at) {
      try {
        if (lunarFormatter === null) {
          lunarFormatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' });
        }
        const parts = lunarFormatter.formatToParts(at);
        const monthText = parts.find((part) => part.type === 'month')?.value ?? '';
        const day = Number((parts.find((part) => part.type === 'day')?.value ?? '').replace(/\D/g, ''));
        if (!monthText || !Number.isFinite(day) || day < 1) return null;
        const leap = monthText.startsWith('闰');
        const bare = leap ? monthText.slice(1) : monthText;
        const index = LUNAR_MONTHS.indexOf(bare);
        if (index < 0) return null;
        return {
          month: index + 1,
          monthName: bare,
          leap,
          day,
          dayName: LUNAR_DAYS[day - 1] ?? String(day),
        };
      } catch {
        return null;
      }
    }

    function solarTermFor(at) {
      const year = at.getFullYear();
      if (year < 2000 || year > 2099) return null;
      const y = year % 100;
      const month = at.getMonth() + 1;
      const day = at.getDate();
      for (let i = 0; i < SOLAR_TERMS.length; i += 1) {
        if (Math.floor(i / 2) + 1 !== month) continue;
        // 21st-century solar-term constant formula: the leap correction is
        // floor(Y/4) for 2000–2099 (`(Y-1)/4` is the 20th-century form and
        // moves every term one day late).
        const offset = Math.floor(y * 0.2422 + SOLAR_TERM_C[i]) - Math.floor(y / 4);
        if (offset === day) return SOLAR_TERMS[i];
      }
      return null;
    }

    // The sidebar grid is narrow, so a cell only carries a mark when the day is
    // genuinely notable: a festival, a solar term, or the first day of a lunar
    // month. Plain lunar days would otherwise out-shout the date number.
    function lunarDayLabel(at) {
      const mmdd = `${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
      const festival = SOLAR_FESTIVALS[mmdd];
      if (festival) return { text: festival, tone: 'festival' };
      const term = solarTermFor(at);
      if (term) return { text: term, tone: 'term' };
      const lunar = lunarFor(at);
      if (!lunar) return null;
      const key = `${lunar.month}-${lunar.day}`;
      const lunarFestival = LUNAR_FESTIVALS[key];
      if (lunarFestival) return { text: lunarFestival, tone: 'festival' };
      if (lunar.day === 1) return { text: lunar.leap ? `闰${lunar.monthName}` : lunar.monthName, tone: 'lunar' };
      return null;
    }

    function lunarHeadline(at) {
      const lunar = lunarFor(at);
      if (!lunar) return '';
      const monthName = lunar.leap ? `闰${lunar.monthName}` : lunar.monthName;
      if (lunar.day === 1) return `农历${monthName}`;
      return `农历${monthName}${lunar.dayName}`;
    }

    function relativeDue(days) {
      if (days === undefined) return '';
      if (days < 0) return translate('overdueBy').replace('{n}', String(-days));
      if (days === 0) return translate('dueToday');
      return translate('dueIn').replace('{n}', String(days));
    }

    // A deadline may carry a minute; every day-key comparison uses the day part.
    const taskDueDate = (task) => (typeof task?.dueDate === 'string' ? task.dueDate : typeof task?.deadline === 'string' ? task.deadline.slice(0, 10) : undefined);
    const taskDueTime = (task) => (typeof task?.dueTime === 'string' ? task.dueTime : undefined);
    const taskDeadlineText = (task) => {
      const day = taskDueDate(task);
      const time = taskDueTime(task);
      return `${day ?? ''}${time ? ` ${time}` : ''}`.trim();
    };

    // An exam (or any one-off event) can be registered twice: once as a task
    // with a deadline and once as a schedule entry. They describe one event, so
    // every calendar surface must show it once. Two titles match when they name
    // the same thing after dropping a trailing "(time / place)" detail and
    // whitespace — "大学英语六级 CET-6（15:00）" and "大学英语六级 CET-6" are one.
    function eventTitleKey(text) {
      return String(text ?? '')
        .replace(/[（(][^）)]*[）)]/g, '')
        .replace(/\s+/g, '')
        .toLowerCase();
    }
    function sameEventTitle(a, b) {
      const x = eventTitleKey(a);
      const y = eventTitleKey(b);
      return Boolean(x) && x === y;
    }
    const taskName = (task) => `${task?.title ?? ''}`.trim() || `${task?.description ?? ''}`.trim();
    // True when a task on `day` already describes the schedule item `title`.
    function taskCoversEvent(task, title, day) {
      if (taskDueDate(task) !== day) return false;
      return sameEventTitle(taskName(task), title);
    }

    // Whole days from today to a YYYY-MM-DD key; negative means past.
    function daysFromToday(key) {
      if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return undefined;
      const [y, m, d] = key.split('-').map(Number);
      const at = new Date(y, m - 1, d);
      if (Number.isNaN(at.getTime())) return undefined;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return Math.round((at.getTime() - today.getTime()) / 86400000);
    }

    // The agenda heading names the day relative to today ("Tomorrow", "in 3
    // days"); this is derived from the selected key, never stored.
    function relativeDayLabel(key) {
      const days = daysFromToday(key);
      if (days === undefined) return '';
      if (days === 0) return translate('agendaToday');
      if (days === 1) return translate('agendaTomorrow');
      if (days === -1) return translate('agendaYesterday');
      return days > 0
        ? translate('agendaInDays').replace('{n}', String(days))
        : translate('agendaAgo').replace('{n}', String(-days));
    }

    // WAI-ARIA month-grid keyboard model. Given the focused day key and the key
    // pressed, return the day that should receive focus, or null when the key
    // is not a navigation key. Home/End bound the Monday-first week; PageUp/
    // PageDown move a month (a year with Shift) and clamp to the month's last
    // day so Jan 31 lands on Feb 28, not Mar 3.
    function gridDestination(fromKey, key, shift) {
      if (typeof fromKey !== 'string') return null;
      const [y, m, d] = fromKey.split('-').map(Number);
      const at = new Date(y, m - 1, d);
      if (Number.isNaN(at.getTime())) return null;
      if (key === 'ArrowLeft') at.setDate(at.getDate() - 1);
      else if (key === 'ArrowRight') at.setDate(at.getDate() + 1);
      else if (key === 'ArrowUp') at.setDate(at.getDate() - 7);
      else if (key === 'ArrowDown') at.setDate(at.getDate() + 7);
      else if (key === 'Home') at.setDate(at.getDate() - ((at.getDay() + 6) % 7));
      else if (key === 'End') at.setDate(at.getDate() + (6 - ((at.getDay() + 6) % 7)));
      else if (key === 'PageUp' || key === 'PageDown') {
        const step = key === 'PageDown' ? 1 : -1;
        const targetYear = shift ? y + step : y;
        const targetMonth = shift ? m - 1 : m - 1 + step;
        const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
        at.setFullYear(targetYear, targetMonth, Math.min(d, lastDay));
      } else return null;
      return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
    }

    // How long ago the task file was last touched, measured in whole days.
    function relativeUpdated(updated) {
      if (typeof updated !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(updated)) return translate('updatedUnknown');
      const [y, m, d] = updated.split('-').map(Number);
      const at = new Date(y, m - 1, d);
      if (Number.isNaN(at.getTime())) return translate('updatedUnknown');
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const days = Math.round((today.getTime() - at.getTime()) / 86400000);
      if (days <= 0) return translate('updatedToday');
      if (days === 1) return translate('updatedYesterday');
      return translate('updatedDaysAgo').replace('{n}', String(days));
    }

    // ---- timeline -----------------------------------------------------------
    // A timeline track is one task's dated nodes: its milestones, its deadline
    // and any timetable occurrence. This layer is pure data (no React, no
    // colour), so the view stays a rendering layer and the maths stays testable.
    const TIMELINE_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

    function timelineDay(key) {
      if (typeof key !== 'string' || !TIMELINE_DAY_RE.test(key)) return null;
      const parts = key.split('-').map(Number);
      const at = new Date(parts[0], parts[1] - 1, parts[2]);
      if (Number.isNaN(at.getTime())) return null;
      if (at.getFullYear() !== parts[0] || at.getMonth() !== parts[1] - 1 || at.getDate() !== parts[2]) return null;
      return at;
    }

    function timelineKey(at) {
      return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
    }

    function timelineShift(key, days) {
      const at = timelineDay(key) ?? new Date();
      at.setHours(0, 0, 0, 0);
      at.setDate(at.getDate() + Number(days || 0));
      return timelineKey(at);
    }

    function timelineDays(fromKey, toKey) {
      const from = timelineDay(fromKey);
      const to = timelineDay(toKey);
      if (!from || !to) return 0;
      return Math.round((to.getTime() - from.getTime()) / 86400000);
    }

    // The Monday a day belongs to. The agenda groups by week so a month of
    // scattered dates reads as four blocks instead of forty flat rows.
    function timelineWeekStart(key) {
      const at = timelineDay(key);
      if (!at) return null;
      at.setDate(at.getDate() - ((at.getDay() + 6) % 7));
      return timelineKey(at);
    }

    // A span is a range, not a moment: a course running all term carries only
    // its timetable blocks, no milestone and no deadline. Painting it as one
    // more event row is what made the old view four identical capsules, so it
    // is separated out and compressed into its own band.
    function timelineIsSpan(track) {
      if (!track || track.synthetic) return false;
      return !track.points.some((point) => point.kind === 'milestone' || point.kind === 'deadline');
    }

    // One row per task, sorted by its first dated node. A task with no dated
    // node (no deadline, no milestone, no timetable entry) has no track.
    function timelineTracksOf(tasks, timetable) {
      const bySlug = new Map();
      const taskBySlug = new Map((Array.isArray(tasks) ? tasks : []).map((task) => [task?.slug, task]));
      const ensure = (slug) => {
        if (!bySlug.has(slug)) bySlug.set(slug, { slug, points: [] });
        return bySlug.get(slug);
      };
      const add = (slug, point) => {
        if (!slug || !timelineDay(point.date)) return;
        ensure(slug).points.push(point);
      };
      const days = timetable && Array.isArray(timetable.days) ? timetable.days : [];
      for (const day of days) {
        const items = Array.isArray(day?.items) ? day.items : [];
        for (const item of items) {
          add(item.slug, {
            date: timelineDay(day?.date) ? day.date : item.date,
            kind: item.kind || 'block',
            label: item.label || item.title || '',
            start: item.start,
            end: item.end,
          });
        }
      }
      for (const task of Array.isArray(tasks) ? tasks : []) {
        for (const milestone of Array.isArray(task?.milestones) ? task.milestones : []) {
          add(task.slug, { date: milestone.date, kind: 'milestone', label: milestone.title || milestone.date, done: !!milestone.done });
        }
        if (task?.deadline) add(task.slug, { date: String(task.deadline).slice(0, 10), kind: 'deadline', label: task.title || task.slug });
      }
      const tracks = [];
      for (const track of bySlug.values()) {
        if (!track.points.length) continue;
        track.points.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.kind).localeCompare(String(b.kind)) || String(a.label).localeCompare(String(b.label)));
        track.start = track.points[0].date;
        track.end = track.points[track.points.length - 1].date;
        tracks.push(track);
      }
      for (const track of tracks) track.parent = taskBySlug.get(track.slug)?.parent || null;
      // A course can own a test, a project can own its parts. When the parent
      // has no dated node of its own, still give it a group row so the child
      // is never shown as an unexplained orphan.
      let grew = true;
      while (grew) {
        grew = false;
        for (const task of Array.isArray(tasks) ? tasks : []) {
          const slug = task?.slug;
          if (!slug || bySlug.has(slug)) continue;
          const children = tracks.filter((track) => taskBySlug.get(track.slug)?.parent === slug);
          if (!children.length) continue;
          const start = children.reduce((value, track) => (String(track.start) < value ? String(track.start) : value), children[0].start);
          const end = children.reduce((value, track) => (String(track.end) > value ? String(track.end) : value), children[0].end);
          const group = { slug, points: [], parent: task.parent || null, synthetic: true, start, end };
          bySlug.set(slug, group);
          tracks.push(group);
          grew = true;
        }
      }
      tracks.sort((a, b) => String(a.start).localeCompare(String(b.start)) || String(a.end).localeCompare(String(b.end)) || String(a.slug).localeCompare(String(b.slug)));
      return tracks;
    }

    // Walk parent links before drawing, so a child row always follows its
    // parent. Tracks are sorted by their first node inside each branch.
    function timelineArrange(tracks) {
      const bySlug = new Map(tracks.map((track) => [track.slug, track]));
      const children = new Map();
      const roots = [];
      for (const track of tracks) {
        const parent = track.parent && bySlug.has(track.parent) ? track.parent : null;
        if (parent) {
          if (!children.has(parent)) children.set(parent, []);
          children.get(parent).push(track);
        } else roots.push(track);
      }
      const order = (a, b) => String(a.start).localeCompare(String(b.start)) || String(a.end).localeCompare(String(b.end)) || String(a.slug).localeCompare(String(b.slug));
      roots.sort(order);
      for (const list of children.values()) list.sort(order);
      const rows = [];
      const seen = new Set();
      const visit = (track, depth) => {
        if (seen.has(track.slug)) return;
        seen.add(track.slug);
        rows.push({ track, depth, childCount: (children.get(track.slug) || []).length });
        for (const child of children.get(track.slug) || []) visit(child, depth + 1);
      };
      for (const track of roots) visit(track, 0);
      for (const track of tracks) if (!seen.has(track.slug)) visit(track, 0);
      return rows;
    }

    // The default window is the whole plan when it fits about six weeks; a
    // longer ledger opens on the 30-day window around today, so it starts
    // readable instead of a hundred overlapping dots.
    function timelineSizeFor(tracks, todayKey) {
      if (!Array.isArray(tracks) || !tracks.length) return '30d';
      const min = tracks.reduce((value, track) => (String(track.start) < value ? String(track.start) : value), tracks[0].start);
      const max = tracks.reduce((value, track) => (String(track.end) > value ? String(track.end) : value), tracks[0].end);
      const span = timelineDays(min, max);
      const near = String(todayKey) >= timelineShift(min, -30) && String(todayKey) <= timelineShift(max, 30);
      return span <= 45 || !near ? 'all' : '30d';
    }

    // Window geometry: `all` spans the plan with two days of air; the fixed
    // sizes are rolling ranges that keep today visible with some look-back.
    const TIMELINE_SIZES = { '2w': 14, '30d': 31, '3m': 91 };
    function timelineWindow(size, anchorKey, tracks) {
      const anchor = timelineDay(anchorKey) ? anchorKey : timelineKey(new Date());
      if (size === 'all' && Array.isArray(tracks) && tracks.length) {
        const min = tracks.reduce((value, track) => (String(track.start) < value ? String(track.start) : value), tracks[0].start);
        const max = tracks.reduce((value, track) => (String(track.end) > value ? String(track.end) : value), tracks[0].end);
        const start = timelineShift(min, -2);
        const end = timelineShift(max, 2);
        return { start, end, days: Math.max(1, timelineDays(start, end) + 1), all: true };
      }
      const length = TIMELINE_SIZES[size] ?? TIMELINE_SIZES['30d'];
      const lookBack = size === '2w' ? 3 : size === '3m' ? 14 : 7;
      const start = timelineShift(anchor, -lookBack);
      const end = timelineShift(start, length - 1);
      return { start, end, days: length, all: false };
    }

    // A manually zoomed or brushed range. Keep it at least one day long and
    // normalise a backward drag before it reaches the renderer.
    function timelineRange(startKey, endKey) {
      const a = timelineDay(startKey);
      const b = timelineDay(endKey);
      if (!a || !b) return null;
      const start = a <= b ? startKey : endKey;
      const end = a <= b ? endKey : startKey;
      return { start, end, days: Math.max(1, timelineDays(start, end) + 1), all: false };
    }

    function timelineStepWindow(size, anchorKey, direction) {
      const length = TIMELINE_SIZES[size] ?? TIMELINE_SIZES['30d'];
      return timelineShift(anchorKey, direction * length);
    }

    // ===== § views-primitives ==================================================
    // the small helpers and leaf components the views draw on: nothing here may need a view
    // =====================================================================

    function SourceButton({ sourceSession, onOpenSource }) {
      if (typeof sourceSession !== 'string' || sourceSession.length === 0) return null;
      const available = canOpenSession() && typeof onOpenSource === 'function';
      return h(
        'button',
        {
          type: 'button',
          style: { ...styles.sourceButton, opacity: available ? 1 : 0.55, cursor: available ? 'pointer' : 'default' },
          disabled: !available,
          title: available ? translate('sourceTitle') : translate('sourceUnavailable'),
          'aria-label': translate('sourceTitle'),
          'data-lanes-source': '',
          onClick: available ? () => onOpenSource(sourceSession) : undefined,
        },
        translate('source'),
      );
    }

    // ---- the one segmented control ----------------------------------------
    // `Segmented` is the only implementation of "a small set of mutually
    // exclusive choices" in the panel. Before it, five call sites each drew
    // their own rail: the view tabs, the calendar month/week switch, the
    // settings tabs, the timeline's window/mode/zoom groups and the status
    // filter chips. They differed in radius (999 vs 10), padding (2/3/4px),
    // weight (500/550/650) and border (some had one, some did not), which is
    // why the panel read as a pile of windows rather than one surface.
    //
    // `dataAttr` is the prop name the tests and the docs already use
    // (`data-lanes-tab`, `data-lanes-calendar-mode`, ...), so the markup hook
    // stays exactly what it was while the drawing moves here.

    function Segmented({ items, value, onPick, dataAttr, label, pressed, scroll = false, size = 'md' }) {
      const rows = Array.isArray(items) ? items : [];
      if (rows.length === 0) return null;
      return h(
        'div',
        {
          style: { ...styles.seg, ...(scroll ? styles.segScroll : null) },
          role: 'group',
          'aria-label': label,
        },
        rows.map((item) => {
          const active = typeof pressed === 'function' ? pressed(item.id) === true : item.id === value;
          return h(
            'button',
            {
              key: item.id,
              type: 'button',
              [dataAttr]: item.id,
              // `aria-pressed` rather than `role="tab"`: these are independent
              // toggles in a group, not a tablist with a tabpanel.
              'aria-pressed': active ? 'true' : 'false',
              title: item.title,
              disabled: item.disabled === true,
              style: {
                ...styles.segBtn,
                ...(size === 'sm' ? styles.segBtnIcon : null),
                ...(active ? styles.segBtnActive : null),
                ...(item.disabled === true ? styles.actionBtnDisabled : null),
              },
              onClick: item.disabled === true ? undefined : () => onPick(item.id),
            },
            item.label,
          );
        }),
      );
    }

    // ---- the one chip ------------------------------------------------------
    // A filter chip carries a count and clears back to "all"; it is close enough
    // to a segment to share the pill and the type scale, and different enough
    // (it sits loose, not on a rail) that it stays its own component.

    function Chip({ id, label, count, active, onPick, dataAttr }) {
      return h(
        'button',
        {
          type: 'button',
          [dataAttr]: id,
          'aria-pressed': active === true ? 'true' : 'false',
          style: { ...styles.chip, ...(active === true ? styles.chipActive : null) },
          onClick: () => onPick(id),
        },
        label,
        count === undefined ? null : h('span', { style: styles.chipCount }, String(count)),
      );
    }

    // ---- the one view header ----------------------------------------------
    // Every full-page surface heads itself the same way: back, title, optional
    // state badge, actions pushed right. `onBack` is optional because the
    // settings page is also embedded in DSH's own dialog, where there is
    // nothing to go back to.

    function ViewHeader({ title, subtitle, onBack, backLabel, backAttr, actions, dataAttr }) {
      return h(
        'div',
        { style: styles.viewHead, ...(dataAttr ? { [dataAttr]: '' } : null) },
        typeof onBack === 'function'
          ? h(
              'button',
              {
                type: 'button',
                style: styles.viewHeadBack,
                'data-lanes-view-back': '',
                ...(backAttr ? { [backAttr]: '' } : null),
                onClick: onBack,
              },
              `‹ ${backLabel ?? translate('editorBack')}`,
            )
          : null,
        h('span', { style: styles.viewHeadTitle, title: typeof title === 'string' ? title : undefined }, title),
        subtitle === undefined || subtitle === null || subtitle === ''
          ? null
          : h('span', { style: styles.viewHeadSub }, subtitle),
        actions ? h('div', { style: styles.viewHeadActions }, actions) : null,
      );
    }

    // ---- the one task action bar ------------------------------------------
    // The legal next moves for a task, as buttons, derived from its state. The
    // state machine is `doing / todo / review / blocked` and a closure always
    // needs evidence + signoff, so "finish" means *hand it to review* — the
    // owner still accepts. Nothing here archives a task: that stays a deliberate
    // act on the board, with its own sign-off.
    //
    // `pending` disables the row while a request is in flight, and every button
    // stops click propagation because the row it usually sits in opens the task.

    function nextMoves(status) {
      if (status === 'doing') return ['pause', 'finish'];
      if (status === 'review') return ['accept', 'reopen'];
      if (status === 'blocked') return ['resume', 'finish'];
      return ['start', 'finish'];
    }

    // Every move as { id, label, state (the state it writes, or null for accept),
    // verdict } so the render and the handler read from one table instead of
    // two parallel switches that could disagree.
    const MOVES = {
      start: { label: 'taskStart', state: 'doing', verdict: 'primary' },
      pause: { label: 'taskPause', state: 'todo', verdict: 'muted' },
      resume: { label: 'taskResume', state: 'doing', verdict: 'primary' },
      finish: { label: 'taskDone', state: 'review', verdict: 'primary' },
      reopen: { label: 'taskReopen', state: 'doing', verdict: 'muted' },
      accept: { label: 'accept', state: null, verdict: 'accept' },
    };

    function TaskActions({ slug, status, onMove, onAccept, pending, busy, compact }) {
      const moves = nextMoves(status);
      const isBusy = busy === true || pending === true;
      return h(
        'span',
        {
          style: { ...styles.actionRow, justifyContent: compact ? 'flex-end' : 'flex-start' },
          role: 'group',
          'aria-label': translate('taskActions'),
          'data-lanes-actions': slug,
        },
        moves.map((id) => {
          const move = MOVES[id];
          if (!move) return null;
          if (id === 'accept' && typeof onAccept !== 'function') return null;
          const verdictStyle =
            move.verdict === 'accept'
              ? styles.actionBtnAccept
              : move.verdict === 'primary'
                ? styles.actionBtnPrimary
                : styles.actionBtnMuted;
          return h(
            'button',
            {
              key: id,
              type: 'button',
              disabled: isBusy,
              'data-lanes-move': `${slug}:${id}`,
              title: translate(move.label),
              style: { ...styles.actionBtn, ...verdictStyle, ...(isBusy ? styles.actionBtnDisabled : null) },
              // The row underneath opens the task; a move must not also navigate.
              onClick: (event) => {
                event.stopPropagation();
                // Accept closes the task rather than changing its state, so it
                // routes to its own handler even when a generic mover is given:
                // MOVES.accept carries `state: null` and a mover that wrote the
                // state through would re-save the same one.
                if (id === 'accept' && typeof onAccept === 'function') onAccept(slug);
                else if (typeof onMove === 'function') onMove(slug, id);
              },
              onKeyDown: (event) => event.stopPropagation(),
            },
            translate(move.label),
          );
        }),
      );
    }

    // ---- the one task card -------------------------------------------------
    // A task used to be drawn as three different objects: the board's row (dot +
    // title, lane pill + slug + due + action buttons, radius 12), the day
    // agenda's row (title + milestones + Source, lane pill + status text + due,
    // no action buttons at all, radius 10, plus a lane-coloured left rule), and
    // the focus strip's row (title + due + effort hours, radius 8, no surface).
    // Same task, same panel, three shapes — so nothing looked like it belonged
    // next to anything else.
    //
    // This is the one card. The fields are fixed and appear in the same order
    // everywhere; a caller can only choose *density* (`compact`) and whether the
    // status word is redundant in context (`showStatus`, false inside a section
    // that is already grouped by that status). Actions come from `TaskActions`,
    // so every card offers the moves its state allows — including the cards in a
    // day's agenda, which used to offer none.
    function TaskCard({
      task,
      onOpenTask,
      onOpenSource,
      onMove,
      onAccept,
      pending,
      busy,
      rowAttr,
      rowName,
      showStatus = true,
      compact = false,
      as = 'div',
      aside,
      note,
      moreActions,
      rootStyle,
    }) {
      const tone = LANE_TONE[task.line] ?? 'var(--dsw-alias-label-tertiary)';
      const row = rowAttr && rowName !== undefined ? { [rowAttr]: rowName } : {};
      return h(
        as,
        {
          'data-lanes-card': '',
          ...row,
          style: { ...styles.item, ...(compact ? styles.itemCompact : null), cursor: 'pointer', ...rootStyle },
          role: 'button',
          tabIndex: 0,
          title: `${task.description} · ${task.slug}`,
          onClick: () => { if (typeof onOpenTask === 'function') onOpenTask(task.slug); },
          onKeyDown: (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              if (typeof onOpenTask === 'function') onOpenTask(task.slug);
            }
          },
        },
        h(
          'span',
          { style: styles.itemHead },
          h('span', { style: { ...styles.dot, background: tone, marginTop: '5px', flexShrink: 0 } }),
          h('span', { style: { ...styles.itemTitle, flex: '1 1 auto', minWidth: 0 } }, task.description),
          task.milestoneTotal
            ? h(
                'span',
                { style: { ...styles.slug, flexShrink: 0 }, title: translate('editorMilestones'), 'data-lanes-milestone-count': task.slug },
                `${task.milestoneDone ?? 0}/${task.milestoneTotal}`,
              )
            : null,
          aside ?? null,
          h(SourceButton, { sourceSession: task.sourceSession, onOpenSource }),
        ),
        note ?? null,
        task.status === 'review'
          ? h(
              'span',
              { style: styles.itemNote, 'data-lanes-row-review': task.slug },
              task.reviewRequest ?? translate('boardReviewMissing'),
            )
          : null,
        h(
          'span',
          { style: styles.itemMeta },
          h(
            'span',
            { style: styles.itemMetaLeft },
            h(
              'span',
              {
                style: { ...styles.lanePill, color: tone, borderColor: LANE_TONE[task.line] ?? 'var(--dsw-alias-border-l2)' },
                title: translate('lane'),
                'data-lanes-row-lane': task.slug,
              },
              task.line ? (translate(LANE_LABEL_KEY[task.line] ?? '') || task.line) : '—',
            ),
            showStatus ? h('span', { style: styles.itemStatus }, translate(task.status ?? 'todo')) : null,
            h('span', { style: styles.slug }, task.slug),
          ),
          h(
            'span',
            { style: styles.itemMetaRight },
            typeof task.daysLeft === 'number'
              ? h(
                  'span',
                  {
                    style: {
                      ...styles.dueText,
                      color: task.daysLeft < 0 ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-tertiary)',
                    },
                    'data-lanes-row-due': task.slug,
                  },
                  relativeDue(task.daysLeft),
                )
              : null,
            moreActions ?? null,
            h(TaskActions, {
              slug: task.slug,
              status: task.status ?? 'todo',
              onMove,
              onAccept,
              pending,
              busy,
              compact: true,
            }),
          ),
        ),
      );
    }

    function MaterialRow({ material, onOpenSource }) {
      const external = /^https?:\/\//i.test(material.target);
      return h(
        'div',
        { 'data-lanes-card': '', style: { ...styles.item, ...styles.itemCompact }, 'data-lanes-material-row': `${material.date}/${material.id}` },
        h(
          'span',
          { style: styles.itemHead },
          h('span', { style: { ...styles.dot, background: KIND_TONE.note ?? 'var(--dsw-alias-label-tertiary)', marginTop: '5px', flexShrink: 0 } }),
          h('span', { style: styles.materialTitle, title: material.title }, material.title),
          h(SourceButton, { sourceSession: material.sourceSession, onOpenSource }),
        ),
        h(
          'span',
          { style: styles.itemMeta },
          h(
            'span',
            { style: styles.itemMetaLeft },
            external
              ? h('a', { href: material.target, target: '_blank', rel: 'noreferrer', style: styles.materialTarget, title: material.target }, material.target)
              : h('span', { style: { ...styles.materialTarget, color: 'inherit', fontFamily: 'var(--dsw-font-markdown-code-font-family, ui-monospace, monospace)' }, title: material.target }, material.target),
          ),
          material.slug ? h('span', { style: styles.slug }, material.slug) : null,
        ),
        material.note ? h('span', { style: styles.materialNote }, material.note) : null,
      );
    }

    function DateDetails({ tasks, materials, courses = [], singleDay, onOpenSource, onOpenTask, onMove, onAccept, pending }) {
      return h(
        'div',
        { style: styles.body, 'data-lanes-date-details': '' },
        h(
          'section',
          { style: styles.detailSection, 'data-lanes-date-tasks': '' },
          h('div', { style: styles.detailHeading }, h('span', null, translate('tasksLabel')), h('span', { style: styles.detailCount }, String(tasks.length))),
          tasks.length === 0
            ? h(
                'div',
                { style: styles.emptyState, 'data-lanes-agenda-empty': '' },
                h('span', { style: styles.emptyGlyph }, '✓'),
                h('span', null, singleDay ? translate('dayEmpty') : translate('rangeEmpty')),
                singleDay ? h('span', { style: styles.emptyHint }, translate('dayEmptyHint')) : null,
              )
            // Same card as the board's, with the status word kept: this list is
            // not grouped by status, so here it carries information. The moves
            // come with it, which the agenda never used to offer.
            : tasks.slice().sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)))
                .map((task) => h(TaskCard, {
                  key: task.slug,
                  task,
                  onOpenTask,
                  onOpenSource,
                  onMove,
                  onAccept,
                  pending: Boolean(pending?.[task.slug]),
                  rowAttr: 'data-lanes-range-row',
                  rowName: task.slug,
                })),
        ),
        h(
          'section',
          { style: styles.detailSection, 'data-lanes-date-courses': '' },
          h('div', { style: styles.detailHeading }, h('span', null, translate('coursesLabel')), h('span', { style: styles.detailCount }, String(courses.length))),
          courses.length === 0
            ? h('div', { style: styles.note, 'data-lanes-courses-empty': '' }, translate('coursesEmpty'))
            : courses
                .slice()
                .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.start ?? '').localeCompare(String(b.start ?? '')))
                .map((item, index) =>
                  h(
                    'div',
                    { key: `${item.date}/${item.title}/${index}`, 'data-lanes-card': '', style: { ...styles.item, ...styles.itemCompact }, 'data-lanes-course-row': `${item.date}/${item.title}` },
                    h(
                      'span',
                      { style: styles.itemHead },
                      h('span', { style: { ...styles.dot, background: toneFor(item), marginTop: '5px', flexShrink: 0 } }),
                      h('span', { style: { ...styles.itemTitle, flex: '1 1 auto', fontWeight: 500 }, title: item.title }, item.title),
                      h('span', { style: styles.courseTime }, `${singleDay ? '' : `${item.date.slice(5)} `}${item.start ?? ''}${item.end ? `-${item.end}` : ''}`),
                    ),
                    item.place ? h('span', { style: styles.itemMeta }, h('span', { style: styles.itemMetaLeft }, h('span', null, `@${item.place}`))) : null,
                  ),
                ),
        ),
        h(
          'section',
          { style: styles.detailSection, 'data-lanes-date-materials': '' },
          h('div', { style: styles.detailHeading }, h('span', null, translate('materialsLabel')), h('span', { style: styles.detailCount }, String(materials.length))),
          materials.length === 0
            ? h('div', { style: styles.note, 'data-lanes-materials-empty': '' }, translate('materialsEmpty'))
            : materials.slice().sort((a, b) => a.date.localeCompare(b.date) || Number(a.id.slice(1)) - Number(b.id.slice(1))).map((material) => h(MaterialRow, { key: `${material.date}/${material.id}`, material, onOpenSource })),
        ),
      );
    }

    // Monday-first week containing the anchor day.

    function weekOf(anchorKey) {
      const days = daysFromToday(anchorKey);
      const at = days === undefined ? new Date() : new Date(`${anchorKey}T00:00:00`);
      at.setHours(0, 0, 0, 0);
      at.setDate(at.getDate() - ((at.getDay() + 6) % 7));
      const keys = [];
      for (let i = 0; i < 7; i += 1) {
        const day = new Date(at.getFullYear(), at.getMonth(), at.getDate() + i);
        keys.push(`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`);
      }
      return keys;
    }

    // ---- week timetable ----------------------------------------------------
    // The month grid reads the server's 180-day expansion; the week view can
    // navigate to any week, so it expands the visible week from the same raw
    // entries and applies the same rules as `occurrences()` in lib/schedule.js.
    // Positions use real minutes (a 08:10-09:50 class is 100 minutes tall) and
    // block edges snap to SNAP_MIN so adjacent columns stay aligned.

    const SNAP_MIN = 5;

    const HOUR_HEIGHT = 46;

    const MIN_BLOCK_HEIGHT = 14;

    // Course blocks get their own accent picked by a title hash so the same class
    // keeps one colour all term; both the base tone and the hash set come from
    // the one palette above, so a custom colour propagates here too.

    function toneFor(item) {
      if (item.kind !== 'course' || typeof item.title !== 'string' || !item.title) {
        return KIND_TONE[item.kind] ?? KIND_TONE.block;
      }
      let hash = 0;
      for (const ch of item.title) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
      return COURSE_PALETTE[hash % COURSE_PALETTE.length];
    }

    const padTwo = (n) => String(n).padStart(2, '0');

    function minutesOf(text) {
      if (typeof text !== 'string') return undefined;
      const hit = text.trim().match(/^(\d{1,2}):(\d{2})$/);
      if (!hit) return undefined;
      const hours = Number(hit[1]);
      const minutes = Number(hit[2]);
      if (hours > 24 || minutes > 59) return undefined;
      return hours * 60 + minutes;
    }

    function clock(minutes) {
      return `${padTwo(Math.floor(minutes / 60))}:${padTwo(minutes % 60)}`;
    }

    /** 1-based week index relative to termStart — mirrors weekNumber() in lib/schedule.js. */

    function weekIndexOf(termStart, key) {
      const [y, m, d] = termStart.split('-').map(Number);
      const [ky, km, kd] = key.split('-').map(Number);
      // Integer whole weeks on the UTC calendar — a local-midnight subtraction
      // loses an hour across a DST change and the week number stalls a week behind.
      const startUTC = Date.UTC(y, m - 1, d);
      const atUTC = Date.UTC(ky, km - 1, kd);
      return Math.floor((atUTC - startUTC) / (7 * 86400000)) + 1;
    }

    /** date key → holiday row ({date, name, rest}) for the dates the panel ships. */

    function holidayMapOf(timetable) {
      const map = new Map();
      const list = Array.isArray(timetable?.holidays) ? timetable.holidays : [];
      for (const row of list) {
        if (row && typeof row.date === 'string') map.set(row.date, row);
      }
      return map;
    }

    /**
     * Expand the timetable's raw entries into the visible week. Returns a Map of
     * date key → items, each item already carrying minutes-since-midnight. A
     * dated entry without a start time is an all-day item. Recurring entries
     * falling on a public holiday are dropped: the day's classes do not meet.
     */

    function weekScheduleDays(timetable, keys, holidays) {
      const entries = Array.isArray(timetable?.entries) ? timetable.entries : [];
      const termStart = typeof timetable?.termStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(timetable.termStart)
        ? timetable.termStart
        : undefined;
      const days = new Map();
      for (const key of keys) {
        const iso = (new Date(`${key}T00:00:00`).getDay() + 6) % 7; // Monday = 0
        const week = termStart ? weekIndexOf(termStart, key) : undefined;
        const items = [];
        for (const entry of entries) {
          const when = entry?.when;
          if (!when || typeof entry.title !== 'string' || !entry.title.trim()) continue;
          let startMin;
          let endMin;
          if (when.kind === 'date') {
            if (when.date !== key) continue;
            startMin = minutesOf(when.start);
            endMin = minutesOf(when.end);
          } else {
            if (!Array.isArray(when.days) || !when.days.includes(iso)) continue;
            if (holidays && holidays.get(key)?.rest === true) continue;
            if (week !== undefined) {
              if (week < 1) continue; // before the term starts
              const spec = entry.weeks;
              if (spec && typeof spec === 'object') {
                if (spec.parity === 'odd' && week % 2 === 0) continue;
                if (spec.parity === 'even' && week % 2 === 1) continue;
                if (Array.isArray(spec.weeks) && !spec.weeks.includes(week)) continue;
              }
            }
            startMin = minutesOf(when.start);
            endMin = minutesOf(when.end);
          }
          const allDay = startMin === undefined;
          items.push({
            id: `${entry.kind}|${entry.title}|${when.kind}|${startMin ?? 'all-day'}`,
            kind: entry.kind,
            title: entry.title,
            place: entry.place,
            allDay,
            startMin,
            endMin: allDay ? undefined : endMin !== undefined && endMin > startMin ? endMin : startMin + 45,
          });
        }
        items.sort((a, b) => (a.startMin ?? -1) - (b.startMin ?? -1) || a.title.localeCompare(b.title));
        days.set(key, items);
      }
      return days;
    }

    /** Give overlapping classes one lane each so they sit side by side. */

    function layoutLanes(items) {
      const timed = items.filter((item) => item.allDay !== true);
      const laneEnds = [];
      for (const item of timed) {
        let lane = -1;
        for (let index = 0; index < laneEnds.length; index += 1) {
          if (laneEnds[index] <= item.startMin) {
            lane = index;
            break;
          }
        }
        if (lane < 0) {
          lane = laneEnds.length;
          laneEnds.push(0);
        }
        laneEnds[lane] = item.endMin;
        item.lane = lane;
      }
      for (const item of timed) item.lanes = Math.max(1, laneEnds.length);
      return timed;
    }

    /** The hour window the grid must cover: the week's own span, never below 8:00-22:00. */

    function weekHourRange(days) {
      let first = Infinity;
      let last = -Infinity;
      for (const items of days.values()) {
        for (const item of items) {
          if (item.allDay === true) continue;
          first = Math.min(first, item.startMin);
          last = Math.max(last, item.endMin);
        }
      }
      if (!Number.isFinite(first)) return { fromHour: 8, toHour: 22 };
      const fromHour = Math.max(0, Math.floor(first / 60));
      let toHour = Math.min(24, Math.ceil(last / 60));
      if (toHour - fromHour < 4) toHour = Math.min(24, fromHour + 4);
      return { fromHour, toHour };
    }

    const QUADRANT_ORDER = ['q1', 'q2', 'q3', 'q4'];

    const DEFAULT_SPLIT = { urgentAt: 50, importantAt: 50 };

    const clampScore = (n) => Math.max(2, Math.min(98, n));

    function splitOf(scoring) {
      const urgentAt = Number(scoring?.urgentAt);
      const importantAt = Number(scoring?.importantAt);
      return {
        // 0–100 is the range the profile validator enforces; a narrower clamp
        // here would display a stored value the server accepts as a different
        // number.
        urgentAt: Number.isFinite(urgentAt) ? Math.max(0, Math.min(100, urgentAt)) : DEFAULT_SPLIT.urgentAt,
        importantAt: Number.isFinite(importantAt) ? Math.max(0, Math.min(100, importantAt)) : DEFAULT_SPLIT.importantAt,
      };
    }

    /**
     * Every active task gets an (urgency, importance) pair in 0–100. A task from
     * an older ledger has no scores, so it is placed from what it does have:
     * urgency from the deadline, importance from the lane. Explicit scores win.
     */

    function scoresFor(task) {
      let u = typeof task.urgency === 'number' ? task.urgency : typeof task.urgencyAuto === 'number' ? task.urgencyAuto : undefined;
      let i = typeof task.importance === 'number' ? task.importance : undefined;
      if (u === undefined) {
        const d = task.daysLeft;
        u = typeof d !== 'number' ? 25 : d < 0 ? 95 : d <= 2 ? 90 : d <= 7 ? 62 : 22;
      }
      if (i === undefined) i = typeof task.importanceAuto === 'number' ? task.importanceAuto : task.line === 'graded' ? 85 : task.line === 'main' ? 72 : task.line === 'creative' ? 58 : task.line === 'explore' ? 28 : 50;
      return { u: Math.max(0, Math.min(100, u)), i: Math.max(0, Math.min(100, i)) };
    }

    function quadrantOf(u, i, split = DEFAULT_SPLIT) {
      return u >= split.urgentAt ? (i >= split.importantAt ? 'q1' : 'q3') : (i >= split.importantAt ? 'q2' : 'q4');
    }

    // Deterministic nudge so two tasks at the same score do not hide each other.

    function hashJitter(text) {
      let h = 0;
      for (const ch of String(text)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
      return { dx: (h % 7) - 3, dy: ((h >> 3) % 7) - 3 };
    }

    function Section({ status, tasks, onAccept, onMove, pending, collapsed, onToggle, onOpenTask }) {
      if (tasks.length === 0) return null;
      const tone = TONE[status] ?? TONE.todo;
      return h(
        'div',
        { 'data-lanes-section': status },
        h(
          'button',
          {
            type: 'button',
            'data-lanes-section-header': status,
            'aria-expanded': collapsed === true ? 'false' : 'true',
            'aria-controls': `lanes-list-${status}`,
            title: collapsed === true ? translate('expandSection') : translate('collapseSection'),
            onClick: () => onToggle(status),
            style: { ...styles.sectionTitle, ...styles.sectionToggle },
          },
          h('span', { style: styles.chevron }, collapsed === true ? '▸' : '▾'),
          h('span', { style: styles.sectionLabel }, h('span', { style: { ...styles.dot, background: tone } }), translate(status)),
          h('span', { style: { ...styles.countPill, color: tone } }, String(tasks.length)),
        ),
        collapsed === true
          ? null
          : h(
              'ul',
              { id: `lanes-list-${status}`, style: styles.list },
              tasks.map((task) =>
                // The section already groups by status, so the status word would
                // say nothing the heading did not. Everything else is the shared
                // card, so this row and the same task in a day's agenda are the
                // same object, not two lookalikes.
                h(TaskCard, {
                  key: task.slug,
                  as: 'li',
                  task,
                  onOpenTask,
                  onMove,
                  onAccept,
                  // `pending` is a slug → flag map owned by the panel, not a
                  // single boolean: two rows can be saving at once.
                  pending: Boolean(pending?.[task.slug]),
                  rowAttr: 'data-lanes-task-row',
                  rowName: task.slug,
                  showStatus: false,
                }),
              ),
            ),
      );
    }

    // The projection already answers "what should I do next" (focus) and "does
    // this week fit" (capacity). Nothing in the panel read either field, so the
    // ranking was only reachable by opening tasks one by one. This puts both at
    // the top of the board, read-only, and clickable through to the task.

    function FocusStrip({ focus, capacity, onOpenTask, onMove, onAccept, pending }) {
      const [open, setOpen] = React.useState(true);
      const rows = Array.isArray(focus) ? focus : [];
      const cap = capacity && typeof capacity === 'object' ? capacity : null;
      if (rows.length === 0 && (!cap || !(cap.count > 0))) return null;
      const loadText = cap
        ? translate('capacityLoad')
            .replace('{load}', String(cap.load))
            .replace('{days}', String(cap.days))
            .replace('{available}', String(cap.available))
        : '';
      return h(
        'div',
        { style: styles.focusCard, 'data-lanes-focus': '' },
        h(
          'button',
          {
            type: 'button',
            onClick: () => setOpen((v) => !v),
            'aria-expanded': open ? 'true' : 'false',
            style: { ...styles.editorSectionTitle, ...styles.sectionToggle },
          },
          h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } }, h('span', { style: styles.chevron }, open ? '▾' : '▸'), translate('focusTitle')),
          h('span', { style: { fontSize: '10px', fontWeight: 500, textTransform: 'none', letterSpacing: 0, color: 'var(--dsw-alias-label-tertiary)' } }, translate('focusHint')),
        ),
        open && cap && cap.count > 0
          ? h(
              'div',
              {
                style: { ...styles.focusCapacity, color: cap.overload ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-tertiary)' },
                'data-lanes-capacity': cap.overload ? 'overload' : 'ok',
              },
              cap.overload ? `${translate('capacityOver').replace('{h}', String(Math.round(cap.overBy * 10) / 10))} · ${loadText}` : loadText,
            )
          : null,
        // The same card again, compact because it sits inside the focus card.
        // It used to be a stripped row that showed neither the lane nor a single
        // action, so "do this next" could not be acted on where it was said.
        open ? rows.map((task) =>
          h(TaskCard, {
            key: task.slug,
            task,
            compact: true,
            onOpenTask,
            onMove,
            onAccept,
            pending: Boolean(pending?.[task.slug]),
            rowAttr: 'data-lanes-focus-row',
            rowName: task.slug,
          }),
        ) : null,
      );
    }

    // The profile is the owner's policy: goals weight importance; about and
    // creed shape how the agent talks. Editing it here is the only in-panel
    // write path, and it goes through the same /lanes/profile handler the tool uses.

    function quickSlug(title) {
      const base = String(title)
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
      const body = base || `t${Date.now().toString(36)}`;
      return /^[a-z0-9]/.test(body) ? body : `t-${body.slice(0, 38)}`;
    }

    function parseQuickAdd(raw) {
      let text = String(raw ?? '').trim();
      if (!text) throw new Error(translate('quickAddNeedTitle'));
      let line;
      const lineHit = text.match(/(?:^|\s)#([ABCD])\b/);
      if (lineHit) { line = LETTER_TO_LANE[lineHit[1]]; text = text.replace(lineHit[0], ' '); }
      let deadline;
      const dateHit = text.match(/(?:^|\s)@(\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2})?)/);
      if (dateHit) { deadline = dateHit[1]; text = text.replace(dateHit[0], ' '); }
      let effortHuman;
      const effortHit = text.match(/(?:^|\s)!(\d+(?:\.\d+)?)h?\b/);
      if (effortHit) { effortHuman = Number(effortHit[1]); text = text.replace(effortHit[0], ' '); }
      const title = text.replace(/\s+/g, ' ').trim();
      if (!title) throw new Error(translate('quickAddNeedTitle'));
      return { slug: quickSlug(title), title, line, deadline, effortHuman };
    }

    // ===== § views =============================================================
    // every view, in call order — each renders primitives only, never another view
    // =====================================================================

    function Calendar({ tasks, materials = [], timetable = null, onDayClick, onDayOpen, range, selectedDay, onReschedule }) {
      const dated = tasks.filter((task) => typeof taskDueDate(task) === 'string');
      const datedMaterials = materials.filter((material) => typeof material.date === 'string' && material.date.length === 10);
      const [cursor, setCursor] = React.useState(() => {
        const at = typeof selectedDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(selectedDay)
          ? new Date(`${selectedDay}T00:00:00`)
          : new Date();
        return { year: at.getFullYear(), month: at.getMonth() };
      });
      const [hoveredDay, setHoveredDay] = React.useState(null);
      // Roving tabindex: exactly one cell is tabbable, the one that holds
      // grid focus. Selection is owned by the panel; focus is owned here.
      const [focusedDay, setFocusedDay] = React.useState(() => (typeof selectedDay === 'string' ? selectedDay : null));
      const pendingFocus = React.useRef(null);
      const cellRefs = React.useRef(new Map());
      // Month ↔ year is one surface, not two: clicking the month title zooms out
      // to a twelve-month grid in place, and picking a month zooms back into it.
      // Nothing is drawn over the panel, so the calendar never looks like a
      // window that opened on top of the sidebar.
      const [yearView, setYearView] = React.useState(null);

      const lastSelected = React.useRef(selectedDay);
      React.useEffect(() => {
        if (typeof selectedDay !== 'string' || selectedDay === lastSelected.current) return;
        lastSelected.current = selectedDay;
        setFocusedDay(selectedDay);
      }, [selectedDay]);
      React.useEffect(() => {
        if (pendingFocus.current === null || pendingFocus.current !== focusedDay) return;
        pendingFocus.current = null;
        cellRefs.current.get(focusedDay)?.focus();
      }, [focusedDay]);

      const shift = (delta) => {
        const base = new Date(cursor.year, cursor.month + delta, 1);
        setCursor({ year: base.getFullYear(), month: base.getMonth() });
        // Keep one cell tabbable in the new month: without this focusedDay still
        // points at the old month's key, no cell matches it, and the whole grid
        // drops out of the keyboard tab order.
        setFocusedDay(keyOf(base.getFullYear(), base.getMonth(), 1));
      };

      const byDay = React.useMemo(() => {
        const map = new Map();
        for (const task of dated) map.set(taskDueDate(task), [...(map.get(taskDueDate(task)) ?? []), task]);
        return map;
      }, [dated]);
      const materialsByDay = React.useMemo(() => {
        const map = new Map();
        for (const material of datedMaterials) map.set(material.date, [...(map.get(material.date) ?? []), material]);
        return map;
      }, [datedMaterials]);
      // Schedule entries (courses, meetings, exams) live in the ledger's
      // timetable, not in the task list: they occupy time without being
      // something you can "finish". The month grid shows them as a third,
      // quieter mark so a day is never blank just because nothing is due.
      const scheduleByDay = React.useMemo(() => {
        const map = new Map();
        const days = Array.isArray(timetable?.days) ? timetable.days : [];
        for (const day of days) {
          if (!day || typeof day.date !== 'string') continue;
          // A schedule copy that a task on the same day already names is the
          // same event registered twice; show the task once and drop the copy.
          const items = (Array.isArray(day.items) ? day.items : []).filter(
            (item) => !tasks.some((task) => taskCoversEvent(task, item.title, day.date)),
          );
          if (items.length > 0) map.set(day.date, items);
        }
        return map;
      }, [timetable, tasks]);
      // Public holidays get their own label in the cell, even on the second and
      // third day of a week-long break where the lunar label alone is silent.
      const holidayByDay = React.useMemo(() => {
        const map = new Map();
        const list = Array.isArray(timetable?.holidays) ? timetable.holidays : [];
        for (const row of list) {
          if (row && typeof row.date === 'string') map.set(row.date, row);
        }
        return map;
      }, [timetable]);

      // Which days carry anything at all, for the year view's mini dot grid.
      const busyKeys = React.useMemo(() => {
        const keys = new Set();
        for (const key of byDay.keys()) keys.add(key);
        for (const key of materialsByDay.keys()) keys.add(key);
        for (const key of scheduleByDay.keys()) keys.add(key);
        return keys;
      }, [byDay, materialsByDay, scheduleByDay]);

      const first = new Date(cursor.year, cursor.month, 1);
      const lead = (first.getDay() + 6) % 7; // Monday-first grid
      const total = new Date(cursor.year, cursor.month + 1, 0).getDate();
      const prevTotal = new Date(cursor.year, cursor.month, 0).getDate();
      const todayKey = (() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      })();

      const keyOf = (year, month, day) =>
        `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

      const cells = [];
      for (let i = lead - 1; i >= 0; i -= 1) {
        const day = prevTotal - i;
        const at = new Date(cursor.year, cursor.month - 1, day);
        const key = keyOf(at.getFullYear(), at.getMonth(), day);
        cells.push({ day, key, at, outside: true, items: byDay.get(key) ?? [], materials: materialsByDay.get(key) ?? [], holiday: holidayByDay.get(key) });
      }
      for (let day = 1; day <= total; day += 1) {
        const key = keyOf(cursor.year, cursor.month, day);
        const at = new Date(cursor.year, cursor.month, day);
        cells.push({ day, key, at, outside: false, items: byDay.get(key) ?? [], materials: materialsByDay.get(key) ?? [], holiday: holidayByDay.get(key) });
      }
      while (cells.length % 7 !== 0) {
        const day = cells.length - lead - total + 1;
        const at = new Date(cursor.year, cursor.month + 1, day);
        const key = keyOf(at.getFullYear(), at.getMonth(), day);
        cells.push({ day, key, at, outside: true, items: byDay.get(key) ?? [], materials: materialsByDay.get(key) ?? [], holiday: holidayByDay.get(key) });
      }
      // One role="row" per week so the grid is navigable by assistive tech.
      const weeks = [];
      for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));

      const monthList = (translate('monthNames') || '').split(',');
      const monthName = monthList[cursor.month] ?? String(cursor.month + 1);
      const now = new Date();
      const isThisMonth = cursor.year === now.getFullYear() && cursor.month === now.getMonth();
      const headline = isThisMonth ? lunarHeadline(now) : lunarHeadline(first);

      return h(
        'div',
        {
          style: styles.calendar,
          'data-lanes-calendar': '',
          'data-lanes-zoom': yearView === null ? 'month' : 'year',
          onKeyDown: (event) => {
            if (event.key !== 'Escape' || yearView === null) return;
            event.preventDefault();
            event.stopPropagation();
            setYearView(null);
          },
        },
        h(
          'div',
          { style: styles.calendarTop },
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', minWidth: 0, flex: '1 1 auto' } },
            h(
              'button',
              {
                type: 'button',
                style: styles.monthTrigger,
                title: yearView === null ? translate('yearView') : translate('backToMonth'),
                'aria-label':
                  yearView === null
                    ? `${translate('yearView')}: ${monthName} ${cursor.year}`
                    : `${translate('backToMonth')}: ${(translate('yearLabel') || '').replace('{year}', String(yearView))}`,
                'aria-pressed': yearView === null ? 'false' : 'true',
                'data-lanes-month-trigger': '',
                onClick: () => setYearView((current) => (current === null ? cursor.year : null)),
              },
              h('span', { style: styles.calendarMonth }, yearView === null ? monthName : (translate('yearLabel') || '').replace('{year}', String(yearView))),
              yearView === null ? h('span', { style: styles.calendarYear }, String(cursor.year)) : null,
            ),
            yearView !== null || headline === '' ? null : h('div', { style: styles.calendarLunar }, headline),
          ),
          h(
            'span',
            { style: styles.calendarNav },
            h(
              'button',
              yearView === null
                ? { type: 'button', style: styles.navButton, title: translate('prevMonth'), 'aria-label': translate('prevMonth'), onClick: () => shift(-1) }
                : {
                    type: 'button',
                    style: styles.navButton,
                    title: translate('prevYear'),
                    'aria-label': translate('prevYear'),
                    'data-lanes-year-step': '-1',
                    onClick: () => setYearView((year) => (year === null ? null : year - 1)),
                  },
              '‹',
            ),
            h(
              'button',
              {
                type: 'button',
                style: styles.todayButton,
                title: yearView === null ? translate('thisMonth') : translate('thisYear'),
                onClick: () => {
                  const today = new Date();
                  setCursor({ year: today.getFullYear(), month: today.getMonth() });
                  if (yearView !== null) {
                    setYearView(today.getFullYear());
                    return;
                  }
                  if (typeof onDayClick === 'function') onDayClick(keyOf(today.getFullYear(), today.getMonth(), today.getDate()), false);
                },
              },
              yearView === null ? translate('thisMonth') : translate('thisYear'),
            ),
            h(
              'button',
              yearView === null
                ? { type: 'button', style: styles.navButton, title: translate('nextMonth'), 'aria-label': translate('nextMonth'), onClick: () => shift(1) }
                : {
                    type: 'button',
                    style: styles.navButton,
                    title: translate('nextYear'),
                    'aria-label': translate('nextYear'),
                    'data-lanes-year-step': '1',
                    onClick: () => setYearView((year) => (year === null ? null : year + 1)),
                  },
              '›',
            ),
          ),
        ),
        yearView !== null
          ? h(
              'div',
              { style: styles.yearMonths, role: 'group', 'aria-label': (translate('yearLabel') || '').replace('{year}', String(yearView)), 'data-lanes-year-grid': '' },
              Array.from({ length: 12 }, (_, month) => {
                // Twelve labels, not twelve calendars. A month earns one dot
                // when anything at all lands inside it, which is enough to see
                // where the year is crowded without turning the zoom into a
                // second month grid.
                const monthFirst = new Date(yearView, month, 1);
                const monthTotal = new Date(yearView, month + 1, 0).getDate();
                let busyDays = 0;
                for (let day = 1; day <= monthTotal; day += 1) {
                  if (busyKeys.has(keyOf(yearView, month, day))) busyDays += 1;
                }
                const active = yearView === cursor.year && month === cursor.month;
                const isNowMonth = yearView === now.getFullYear() && month === now.getMonth();
                return h(
                  'button',
                  {
                    key: month,
                    type: 'button',
                    style: {
                      ...styles.yearCell,
                      ...(isNowMonth && !active ? styles.yearCellNow : null),
                      ...(active ? styles.yearCellActive : null),
                    },
                    'aria-pressed': active ? 'true' : 'false',
                    'aria-label': `${monthList[month] ?? String(month + 1)} ${yearView}${busyDays > 0 ? ` · ${busyDays}` : ''}${isNowMonth ? ` · ${translate('thisMonth')}` : ''}`,
                    'data-lanes-year-month': String(month),
                    'data-lanes-year-busy': busyDays > 0 ? String(busyDays) : undefined,
                    onClick: () => {
                      const lastDay = new Date(yearView, month + 1, 0).getDate();
                      const anchor = typeof focusedDay === 'string' ? Number(focusedDay.slice(8, 10)) : 1;
                      const next = keyOf(yearView, month, Math.min(Number.isFinite(anchor) ? anchor : 1, lastDay));
                      setCursor({ year: yearView, month });
                      setFocusedDay(next);
                      setYearView(null);
                      pendingFocus.current = next;
                    },
                  },
                  h('span', { style: styles.yearMonth }, monthList[month] ?? String(month + 1)),
                  busyDays > 0 ? h('span', { style: styles.yearBusyDot, 'aria-hidden': 'true' }) : null,
                );
              }),
            )
          : h(
          'div',
          { style: styles.grid, role: 'grid', 'aria-label': `${monthName} ${cursor.year}`, 'aria-colcount': '7', 'data-lanes-grid-body': '' },
          h(
            'div',
            { role: 'row', style: styles.gridRow },
            Array.from({ length: 7 }, (_, i) => {
              const rest = i >= 5;
              const label = (translate('weekday') || '').split(',')[i] ?? '';
              return h(
                'div',
                { key: `wd-${i}`, role: 'columnheader', style: { ...styles.weekday, ...(rest ? styles.weekdayRest : null) }, 'data-lanes-weekday': String(i) },
                label,
              );
            }),
          ),
          weeks.map((week, weekIndex) =>
            h(
              'div',
              { key: `w${weekIndex}`, role: 'row', style: styles.gridRow },
              week.map((cell) => {
            const mark = cell.outside
              ? null
              : cell.holiday?.rest === true
                ? { text: cell.holiday.name, tone: 'festival' }
                : lunarDayLabel(cell.at);
            // A day is busy if anything at all lands on it: a task deadline,
            // a material, or a scheduled class/meeting. Schedule entries get
            // their own quieter dot so a course never looks like a deadline.
            const scheduleItems = cell.outside ? [] : scheduleByDay.get(cell.key) ?? [];
            const busy = cell.items.length > 0 || cell.materials.length > 0 || scheduleItems.length > 0;
            const picked = range !== null && range !== undefined
              ? cell.key >= range.from && cell.key <= range.to
              : cell.key === selectedDay;
            const interactive = typeof onDayClick === 'function';
            return h(
              interactive ? 'button' : 'div',
              {
                key: cell.key,
                type: interactive ? 'button' : undefined,
                style: {
                  ...styles.cell,
                  ...(interactive ? styles.cellInteractive : null),
                  ...(cell.outside ? styles.cellOutside : null),
                  ...(picked && range !== null && range !== undefined ? styles.cellPicked : null),
                  ...(hoveredDay === cell.key && !picked ? styles.cellHover : null),
                },
                title: [
                  `${cell.key}${mark ? ` ${mark.text}` : ''}`,
                  ...cell.items.map((task) => `${task.description} · ${task.slug}`),
                  ...scheduleItems.map((item) => `${item.start ?? ''} ${item.title}`),
                  ...cell.materials.map((material) => `${material.title} · ${material.target}`),
                ].join('\n'),
                'aria-pressed': interactive ? (picked ? 'true' : 'false') : undefined,
                role: interactive ? 'gridcell' : undefined,
                tabIndex: interactive ? (cell.key === focusedDay ? 0 : -1) : undefined,
                'aria-selected': interactive ? (picked ? 'true' : 'false') : undefined,
                'aria-label': interactive
                  ? busy
                    ? `${cell.key}, ${translate('itemCount').replace('{n}', String(cell.items.length + cell.materials.length))}`
                    : cell.key
                  : undefined,
                'data-lanes-day': cell.key,
                'data-lanes-outside': cell.outside ? '' : undefined,
                'data-lanes-picked': picked ? '' : undefined,
                ref: interactive
                  ? (node) => {
                      if (node) cellRefs.current.set(cell.key, node);
                      else cellRefs.current.delete(cell.key);
                    }
                  : undefined,
                onClick: interactive
                  ? (event) => {
                      setFocusedDay(cell.key);
                      onDayClick(cell.key, event.shiftKey === true);
                    }
                  : undefined,
                onDoubleClick:
                  interactive && typeof onDayOpen === 'function'
                    ? () => onDayOpen(cell.key)
                    : undefined,
                onKeyDown: interactive
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onDayClick(cell.key, event.shiftKey === true);
                        return;
                      }
                      const target = gridDestination(cell.key, event.key, event.shiftKey === true);
                      if (target === null) return;
                      event.preventDefault();
                      const at = new Date(`${target}T00:00:00`);
                      setCursor({ year: at.getFullYear(), month: at.getMonth() });
                      setFocusedDay(target);
                      pendingFocus.current = target;
                    }
                  : undefined,
                onMouseEnter: interactive ? () => setHoveredDay(cell.key) : undefined,
                onMouseLeave: interactive ? () => setHoveredDay(null) : undefined,
                onFocus: interactive ? () => setHoveredDay(cell.key) : undefined,
                onBlur: interactive ? () => setHoveredDay(null) : undefined,
                onDragOver: interactive && typeof onReschedule === 'function' ? (event) => { event.preventDefault(); } : undefined,
                onDrop: interactive && typeof onReschedule === 'function'
                  ? (event) => {
                      event.preventDefault();
                      const slug = event.dataTransfer?.getData('text/plain') || '';
                      if (slug) onReschedule(slug, cell.key);
                    }
                  : undefined,
              },
              h(
                'span',
                {
                  style: {
                    ...styles.cellDay,
                    ...(cell.key === todayKey ? styles.cellToday : null),
                    ...(cell.key === selectedDay ? styles.cellDaySelected : null),
                    ...(picked && cell.key !== selectedDay ? styles.cellDayRange : null),
                    ...(cell.key !== todayKey && cell.key !== selectedDay && busy ? styles.cellBusy : null),
                  },
                },
                String(cell.day),
              ),
              mark === null
                ? null
                : h(
                    'span',
                    {
                      'data-lanes-lunar-mark': mark.tone ?? 'month',
                      style: {
                        ...styles.cellMark,
                        ...(mark.tone === 'festival' ? styles.cellMarkFestival : null),
                        ...(mark.tone === 'term' ? styles.cellMarkTerm : null),
                      },
                    },
                    mark.text,
                  ),
              busy
                ? h(
                    'span',
                    { style: styles.cellDots },
                    scheduleItems.slice(0, 2).map((item) =>
                      h('span', {
                        key: `s-${item.kind}-${item.title}-${item.start ?? ''}`,
                        style: styles.cellScheduleDot,
                        title: `${item.start ?? ''} ${item.title}`.trim(),
                        'data-lanes-schedule-dot': item.kind,
                      }),
                    ),
                    cell.items.slice(0, 2).map((task) =>
                      h('span', {
                        key: task.slug,
                        style: { ...styles.cellDot, background: LANE_TONE[task.line] ?? 'var(--dsw-alias-state-idle-primary)' },
                        title: `${translate('rescheduleHint')}: ${task.description} · ${task.slug}`,
                        draggable: typeof onReschedule === 'function',
                        'data-lanes-drag-task': task.slug,
                        onDragStart: typeof onReschedule === 'function'
                          ? (event) => {
                              if (event.dataTransfer) {
                                event.dataTransfer.setData('text/plain', task.slug);
                                event.dataTransfer.effectAllowed = 'move';
                              }
                            }
                          : undefined,
                      }),
                    ),
                    cell.items.length > 2
                      ? h('span', { key: 'more', style: styles.cellMore, 'data-lanes-more': String(cell.items.length - 2) }, `+${cell.items.length - 2}`)
                      : null,
                    cell.materials.length > 0
                      ? h('span', { key: 'materials', style: styles.cellMaterialDot, title: translate('materialDot'), 'data-lanes-material-dot': '' })
                      : null,
                  )
                : null,
              );
            }),
          ),
          ),
        ),
        h(
          'div',
          { style: styles.calendarHint, 'data-lanes-calendar-hint': '' },
          yearView === null
            ? [
                h('span', { key: 'click' }, translate('calendarClickHint')),
                h('span', { key: 'key', style: styles.hintKey }, 'Shift'),
                h('span', { key: 'hint' }, translate('calendarHint')),
              ]
            : [
                h('span', { key: 'zoom' }, translate('calendarYearHint')),
                h('span', { key: 'key', style: styles.hintKey }, 'Esc'),
                h('span', { key: 'back' }, translate('backToMonth')),
              ],
        ),
      );
    }

    function WeekView({ anchor, timetable, tasks, onDayClick, onShiftWeek }) {
      const keys = weekOf(anchor);
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${padTwo(now.getMonth() + 1)}-${padTwo(now.getDate())}`;
      const holidays = holidayMapOf(timetable);
      const days = weekScheduleDays(timetable, keys, holidays);
      const dueByDay = new Map();
      for (const task of tasks) {
        const day = taskDueDate(task);
        if (!day) continue;
        dueByDay.set(day, [...(dueByDay.get(day) ?? []), task]);
      }
      // The week grid is time-first: when a schedule block and a task describe
      // the same event on a day, keep the block (it carries the hour and place)
      // and drop the task's duplicate chip, so the event still shows once.
      const scheduleTitlesByDay = new Map();
      for (const [key, items] of days) scheduleTitlesByDay.set(key, items.map((item) => item.title));
      const coveredBySchedule = (task) => {
        const day = taskDueDate(task);
        const titles = day ? (scheduleTitlesByDay.get(day) ?? []) : [];
        return titles.some((title) => sameEventTitle(taskName(task), title));
      };
      const timedDue = (key) => (dueByDay.get(key) ?? []).filter((task) => typeof taskDueTime(task) === 'string' && !coveredBySchedule(task));
      const allDayDue = (key) => (dueByDay.get(key) ?? []).filter((task) => typeof taskDueTime(task) !== 'string' && !coveredBySchedule(task));
      const weekdays = (translate('weekday') || '').split(',');
      const head = keys[0] ?? anchor;
      const tail = keys[6] ?? anchor;
      const termStart = typeof timetable?.termStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(timetable.termStart)
        ? timetable.termStart
        : undefined;
      const weekNo = termStart ? weekIndexOf(termStart, head) : undefined;
      const { fromHour, toHour } = weekHourRange(days);
      const pxPerMin = HOUR_HEIGHT / 60;
      const snap = (px) => Math.round(px / (SNAP_MIN * pxPerMin)) * (SNAP_MIN * pxPerMin);
      const canvasHeight = (toHour - fromHour) * HOUR_HEIGHT;
      const hours = [];
      for (let hour = fromHour; hour <= toHour; hour += 1) hours.push(hour);
      const hasAny = [...days.values()].some((items) => items.length > 0)
        || keys.some((key) => (dueByDay.get(key) ?? []).length > 0);
      return h(
        'div',
        { style: styles.weekGrid, 'data-lanes-week': '', role: 'grid', 'aria-label': translate('weekGridLabel') },
        h(
          'div',
          { style: styles.weekTop },
          h(
            'span',
            { style: { display: 'flex', alignItems: 'baseline', gap: '6px', minWidth: 0, overflow: 'hidden' } },
            weekNo !== undefined && weekNo >= 1
              ? h('span', { style: styles.weekNo, 'data-lanes-week-no': String(weekNo) }, translate('weekOfTerm').replace('{n}', String(weekNo)))
              : null,
            h('span', { style: styles.weekRange, 'data-lanes-week-range': '' }, translate('weekRange').replace('{from}', head).replace('{to}', tail)),
          ),
          h(
            'span',
            { style: { display: 'flex', alignItems: 'center', gap: '2px' } },
            h('button', { type: 'button', style: styles.navButton, title: translate('prevWeek'), 'aria-label': translate('prevWeek'), 'data-lanes-week-nav': 'prev', onClick: () => onShiftWeek(-1) }, '‹'),
            h('button', { type: 'button', style: styles.todayButton, title: translate('thisWeek'), onClick: () => onDayClick(todayKey || head, false) }, translate('thisWeek')),
            h('button', { type: 'button', style: styles.navButton, title: translate('nextWeek'), 'aria-label': translate('nextWeek'), 'data-lanes-week-nav': 'next', onClick: () => onShiftWeek(1) }, '›'),
          ),
        ),
        h(
          'div',
          { style: styles.weekHead, role: 'row' },
          h('span', { style: styles.weekGutterCell, role: 'columnheader' }, ''),
          keys.map((key, index) =>
            h(
              'button',
              {
                key,
                type: 'button',
                role: 'columnheader',
                style: { ...styles.weekHeadDay, ...(key === todayKey ? styles.weekHeadToday : null) },
                title: key,
                'aria-label': `${key} ${weekdays[index] ?? ''}`,
                'data-lanes-week-day': key,
                onClick: () => onDayClick(key, false),
              },
              h('span', { style: styles.weekHeadName }, weekdays[index] ?? ''),
              holidays.get(key)?.rest === true
                ? h('span', { style: styles.weekHeadHoliday, 'data-lanes-week-holiday': holidays.get(key).name }, holidays.get(key).name)
                : null,
              h(
                'span',
                { style: { display: 'flex', alignItems: 'baseline', gap: '1px' } },
                h('span', { style: styles.weekHeadMonth }, `${Number(key.slice(5, 7))}/`),
                h(
                  'span',
                  { style: { ...styles.weekHeadNum, color: key === todayKey ? 'var(--dsw-alias-state-business-primary)' : 'var(--dsw-alias-label-primary)' } },
                  String(Number(key.slice(8, 10))),
                ),
              ),
            ),
          ),
        ),
        h(
          'div',
          { style: styles.weekAllDay, role: 'row', 'data-lanes-week-allday': '' },
          h('span', { style: styles.weekBandLabel, role: 'rowheader' }, translate('weekAllDay')),
          h(
            'div',
            { style: styles.weekBandItems, role: 'gridcell' },
            keys.flatMap((key) => [
              ...(days.get(key) ?? [])
                .filter((item) => item.allDay === true)
                .map((item) =>
                  h(
                    'span',
                    { key: `a-${key}-${item.id}`, style: styles.weekAllDayChip, title: item.title, 'data-lanes-week-allday-item': item.title },
                    h('span', { style: styles.weekBandDay }, weekdays[keys.indexOf(key)] ?? ''),
                    item.title,
                  ),
                ),
              ...allDayDue(key).map((task) =>
                h(
                  'span',
                  {
                    key: `t-${key}-${task.slug}`,
                    style: { ...styles.weekAllDayChip, borderColor: LANE_TONE[task.line] ?? 'var(--dsw-alias-border-l1)' },
                    title: `${task.description} · ${task.slug}`,
                    'data-lanes-week-due': task.slug,
                  },
                  h('span', { style: styles.weekBandDay }, weekdays[keys.indexOf(key)] ?? ''),
                  `⚑ ${task.description}`,
                ),
              ),
            ]),
          ),
        ),
        hasAny ? null : h('div', { style: styles.note, 'data-lanes-week-empty': '' }, translate('weekNoClass')),
        h(
          'div',
          { style: styles.weekDeadlineBand, role: 'row', 'data-lanes-week-deadline-band': '' },
          h('span', { style: styles.weekBandLabel, role: 'rowheader' }, translate('weekDeadline')),
          h(
            'div',
            { style: styles.weekBandItems, role: 'gridcell' },
            keys.flatMap((key) =>
              timedDue(key).map((task) =>
                h(
                  'span',
                  {
                    key: `d-${key}-${task.slug}`,
                    style: { ...styles.weekAllDayChip, borderColor: 'var(--dsw-alias-state-error-primary)', color: 'var(--dsw-alias-state-error-primary)' },
                    title: `${taskDueTime(task)} ${task.description} · ${task.slug}`,
                    'data-lanes-week-deadline-chip': task.slug,
                  },
                  h('span', { style: styles.weekBandDay }, weekdays[keys.indexOf(key)] ?? ''),
                  `${taskDueTime(task)} ${task.description}`,
                ),
              ),
            ),
          ),
        ),
        h(
          'div',
          { style: { ...styles.weekCanvas, height: `${canvasHeight}px` }, role: 'row', 'data-lanes-week-canvas': `${fromHour}-${toHour}` },
          hours.map((hour) =>
            hour < toHour
              ? h('div', { key: `line-${hour}`, style: { ...styles.weekLine, top: `${(hour - fromHour) * HOUR_HEIGHT}px` } })
              : null,
          ),
          hours.map((hour) =>
            hour < toHour
              ? h('div', { key: `half-${hour}`, style: { ...styles.weekLineHalf, top: `${(hour - fromHour) * HOUR_HEIGHT + HOUR_HEIGHT / 2}px` } })
              : null,
          ),
          hours.map((hour) =>
            h(
              'span',
              { key: `label-${hour}`, style: { ...styles.weekHourLabel, top: `${(hour - fromHour) * HOUR_HEIGHT}px` }, 'data-lanes-week-hour': `${padTwo(hour)}:00` },
              `${padTwo(hour)}:00`,
            ),
          ),
          h(
            'div',
            { style: styles.weekColumns },
            keys.map((key) =>
              h(
                'div',
                {
                  key,
                  style: { ...styles.weekColumn, ...(key === todayKey ? styles.weekColumnToday : null) },
                  role: 'gridcell',
                  'data-lanes-week-col': key,
                },
                layoutLanes(days.get(key) ?? []).map((item) => {
                  const top = snap(Math.max(0, item.startMin - fromHour * 60) * pxPerMin);
                  const duration = Math.max(SNAP_MIN, item.endMin - item.startMin);
                  const height = Math.max(MIN_BLOCK_HEIGHT, snap(duration * pxPerMin));
                  const lanes = Math.max(1, item.lanes ?? 1);
                  const width = 100 / lanes;
                  const tone = toneFor(item);
                  return h(
                    'div',
                    {
                      key: item.id,
                      style: {
                        ...styles.weekBlock,
                        top: `${top}px`,
                        height: `${height}px`,
                        left: `calc(${item.lane * width}% + 1px)`,
                        width: `calc(${width}% - 2px)`,
                        borderLeftColor: tone,
                        borderColor: `color-mix(in srgb, ${tone} 32%, var(--dsw-alias-border-l1))`,
                        background: `color-mix(in srgb, ${tone} 14%, var(--dsw-alias-bg-layer-1))`,
                      },
                      title: `${item.title}${item.place ? ` @ ${item.place}` : ''}${item.teacher ? ` · ${item.teacher}` : ''} · ${clock(item.startMin)}-${clock(item.endMin)}`,
                      'data-lanes-week-block': item.title,
                      'data-lanes-week-block-day': key,
                      'data-lanes-week-start': clock(item.startMin),
                      'data-lanes-week-end': clock(item.endMin),
                      'data-lanes-week-duration': String(item.endMin - item.startMin),
                    },
                    h('span', { style: styles.weekBlockTitle }, item.title),
                    item.place && height >= 30 ? h('span', { style: styles.weekBlockPlace }, `@${item.place}`) : null,
                    height >= 52 ? h('span', { style: styles.weekBlockTime }, `${clock(item.startMin)}-${clock(item.endMin)}`) : null,
                  );
                }),
                timedDue(key).map((task) => {
                  const [hh, mm] = String(taskDueTime(task)).split(':').map(Number);
                  const at = snap(Math.max(0, hh * 60 + mm - fromHour * 60) * pxPerMin);
                  const top = Math.max(0, Math.min(canvasHeight - 12, at));
                  return h(
                    'div',
                    {
                      key: `due-${task.slug}`,
                      style: { ...styles.weekDeadlineLine, top: `${top}px` },
                      title: `${taskDueTime(task)} ${task.description} · ${task.slug}`,
                      'data-lanes-week-deadline': task.slug,
                    },
                    h('span', { style: styles.weekDeadlineLabel }, `⚑ ${taskDueTime(task)} ${task.description}`),
                  );
                }),
              ),
            ),
          ),
        ),
      );
    }


    // ---- Eisenhower matrix -------------------------------------------------
    // QUADRANT (its per-quadrant colour/label/hint) is built by refreshDerived()
    // from the palette above, so the matrix follows the same colour table.

    function MatrixView({ tasks, onAccept, onMove, pending, scoring, onOpenTask, onSaved }) {
      const split = splitOf(scoring);
      const [selected, setSelected] = React.useState(null);
      const [showHidden, setShowHidden] = React.useState(false);
      // A finished task (review = done, awaiting signoff) is no longer outstanding
      // work: its dot leaves the matrix instead of sitting in a quadrant forever.
      // A task the owner hid (matrixHidden) leaves it too, unless revealed.
      const hiddenCount = tasks.filter((task) => task.status !== 'review' && task.matrixHidden === true).length;
      const visible = tasks.filter((task) => task.status !== 'review' && (showHidden === true || task.matrixHidden !== true));
      const plotted = visible.map((task) => {
        const { u, i } = scoresFor(task);
        const jitter = hashJitter(task.slug);
        return { task, u, i, q: quadrantOf(u, i, split), x: clampScore(u + jitter.dx), y: clampScore(i + jitter.dy) };
      });
      const counts = { q1: 0, q2: 0, q3: 0, q4: 0 };
      for (const item of plotted) counts[item.q] += 1;
      const picked = plotted.find((item) => item.task.slug === selected) ?? null;
      const toggleHidden = async (task) => {
        try {
          const response = await fetch(TASK_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ slug: task.slug, matrixHidden: task.matrixHidden !== true }),
          });
          const body = await response.json().catch(() => ({}));
          if (body?.ok !== true) throw new Error(body?.message || translate('editorSaveFailed'));
          setSelected(null);
          if (typeof onSaved === 'function') onSaved();
        } catch {
          // Leave the dot where it is; the panel's next refresh reflects the truth.
        }
      };
      const boxStyle = (q) => {
        const right = q === 'q1' || q === 'q3';
        const top = q === 'q1' || q === 'q2';
        return {
          left: right ? `${split.urgentAt}%` : 0,
          top: top ? 0 : `${100 - split.importantAt}%`,
          width: right ? `${100 - split.urgentAt}%` : `${split.urgentAt}%`,
          height: top ? `${100 - split.importantAt}%` : `${split.importantAt}%`,
          background: `color-mix(in srgb, ${QUADRANT[q].color} 8%, transparent)`,
        };
      };
      return h(
        'div',
        { style: styles.matrixWrap, 'data-lanes-matrix': '' },
        h(
          'div',
          { style: styles.matrixCounts },
          QUADRANT_ORDER.map((q) =>
            h(
              'span',
              { key: q, style: styles.matrixCount, 'data-lanes-matrix-count': q },
              h('span', { style: { ...styles.matrixSwatch, background: QUADRANT[q].color } }),
              `${translate(QUADRANT[q].label)} ${counts[q]}`,
            ),
          ),
          hiddenCount > 0
            ? h(
                'button',
                {
                  type: 'button',
                  style: { ...styles.matrixCount, cursor: 'pointer', border: 0, background: 'transparent', font: 'inherit', padding: 0, color: 'var(--dsw-alias-label-tertiary)' },
                  'data-lanes-matrix-hidden-toggle': '',
                  'aria-pressed': showHidden === true ? 'true' : 'false',
                  onClick: () => setShowHidden((current) => current !== true),
                },
                translate(showHidden === true ? 'matrixHideHidden' : 'matrixShowHidden').replace('{n}', String(hiddenCount)),
              )
            : null,
        ),
        plotted.length === 0
          ? h('div', { style: styles.note, 'data-lanes-matrix-empty': '' }, translate('matrixEmpty'))
          : h(
              'div',
              { style: styles.matrixPlot, 'data-lanes-matrix-plot': '' },
              QUADRANT_ORDER.map((q) => h('div', { key: q, style: { ...styles.matrixQuad, ...boxStyle(q) } })),
              h('div', { style: { ...styles.matrixMidV, left: `${split.urgentAt}%` } }),
              h('div', { style: { ...styles.matrixMidH, top: `${100 - split.importantAt}%`, bottom: 'auto' } }),
              h('span', { style: styles.matrixAxisX }, translate('matrixAxisX')),
              h('span', { style: styles.matrixAxisY }, translate('matrixAxisY')),
              plotted.map((item) =>
                h('button', {
                  key: item.task.slug,
                  type: 'button',
                  title: `${item.task.description} · ${translate(QUADRANT[item.q].label)} · ${translate(QUADRANT[item.q].hint)}`,
                  'data-lanes-matrix-dot': item.task.slug,
                  'data-lanes-quadrant': item.q,
                  'aria-label': item.task.description,
                  style: {
                    ...styles.matrixDot,
                    left: `${item.x}%`,
                    bottom: `${item.y}%`,
                    background: QUADRANT[item.q].color,
                    borderColor: QUADRANT[item.q].color,
                    ...(item.task.slug === selected ? styles.matrixDotActive : null),
                  },
                  onClick: () => setSelected(item.task.slug),
                }),
              ),
            ),
        plotted.length === 0 ? null : h('div', { style: styles.matrixHint }, translate('matrixHint')),
        picked === null
          ? null
          : h(
              TaskCard,
              {
                task: picked.task,
                onOpenTask,
                onMove,
                onAccept,
                pending: pending === true,
                rowAttr: 'data-lanes-matrix-detail',
                rowName: picked.task.slug,
                rootStyle: styles.matrixDetail,
                aside: h(
                  'span',
                  { style: { ...styles.matrixQuadPill, color: QUADRANT[picked.q].color, borderColor: QUADRANT[picked.q].color, flexShrink: 0 } },
                  `${translate(QUADRANT[picked.q].label)} · ${translate(QUADRANT[picked.q].hint)}`,
                ),
                note: h(
                  'span',
                  { style: styles.itemNote },
                  h('span', null, translate('matrixScore').replace('{u}', String(Math.round(picked.u))).replace('{i}', String(Math.round(picked.i)))),
                  typeof picked.task.effortHuman === 'number'
                    ? ` · ${picked.task.overdue
                        ? translate('matrixOverdue')
                        : translate('matrixEffort')
                            .replace('{h}', String(picked.task.effortHuman))
                            .replace('{a}', picked.task.aiDoable === false ? '—' : String(picked.task.effortAi ?? '?'))}`
                    : null,
                  typeof picked.task.importanceWhy === 'string' ? ` · ${translate('matrixWhy')}: ${picked.task.importanceWhy}` : null,
                ),
                moreActions: h(
                  'span',
                  { style: { display: 'inline-flex', gap: '4px', flexShrink: 0 } },
                  h(
                    'button',
                    {
                      type: 'button',
                      style: { ...styles.secondary, ...styles.btnXs },
                      'data-lanes-matrix-edit': picked.task.slug,
                      onClick: (event) => { event.stopPropagation(); if (typeof onOpenTask === 'function') onOpenTask(picked.task.slug); },
                    },
                    translate('openTask'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      style: { ...styles.secondary, ...styles.btnXs },
                      'data-lanes-matrix-hide': picked.task.slug,
                      onClick: (event) => { event.stopPropagation(); toggleHidden(picked.task); },
                    },
                    translate(picked.task.matrixHidden === true ? 'matrixUnhide' : 'matrixHide'),
                  ),
                ),
              },
            ),
      );
    }

    function SettingsView({ root, onClose, onSaved, onRefresh, embedded, goalProgress }) {
      const [loading, setLoading] = React.useState(true);
      const [error, setError] = React.useState(null);
      const [notice, setNotice] = React.useState(null);
      const [about, setAbout] = React.useState('');
      const [creed, setCreed] = React.useState('');
      const [goals, setGoals] = React.useState([]);
      const [scoring, setScoring] = React.useState({});
      const [behavior, setBehavior] = React.useState({});
      const [colors, setColors] = React.useState({});
      const [defaults, setDefaults] = React.useState({});
      const [ledgerRoot, setLedgerRoot] = React.useState('');
      const [tab, setTab] = React.useState('goals');
      const [saving, setSaving] = React.useState(false);
      const [reloadTick, setReloadTick] = React.useState(0);
      const [exporting, setExporting] = React.useState(false);
      const [backing, setBacking] = React.useState(false);
      const [preview, setPreview] = React.useState({ phase: 'idle', text: '', message: '' });

      React.useEffect(() => {
        let alive = true;
        fetch('/lanes/profile', { headers: { accept: 'application/json' } })
          .then((response) => response.json())
          .then((data) => {
            if (!alive) return;
            if (data?.ok === false && data.kind === 'error') throw new Error(data.message || 'error');
            setAbout(typeof data?.about === 'string' ? data.about : '');
            setCreed(Array.isArray(data?.creed) ? data.creed.join('\n') : '');
            setGoals(Array.isArray(data?.goals) ? data.goals : []);
            setScoring(data?.scoring && typeof data.scoring === 'object' ? data.scoring : {});
            setBehavior(data?.behavior && typeof data.behavior === 'object' ? data.behavior : {});
            setColors(data?.colors && typeof data.colors === 'object' ? data.colors : {});
            setDefaults(data?.defaults && typeof data.defaults === 'object' ? data.defaults : {});
            setLedgerRoot(typeof data?.root === 'string' ? data.root : '');
            setLoading(false);
          })
          .catch((reason) => {
            if (!alive) return;
            setError(String(reason?.message || reason));
            setLoading(false);
          });
        return () => { alive = false; };
      }, [reloadTick]);

      const updateGoal = (index, patch) =>
        setGoals((rows) => rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
      const addGoal = () => setGoals((rows) => [...rows, { id: '', title: '', weight: 50, horizon: '', metric: '', target: '' }]);
      const removeGoal = (index) => setGoals((rows) => rows.filter((_, at) => at !== index));

      async function save() {
        setSaving(true);
        setError(null);
        setNotice(null);
        try {
          const response = await fetch('/lanes/profile', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({
              about,
              creed: creed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
              scoring,
              behavior,
              colors,
              goals: goals.map((goal) => ({
                id: String(goal.id ?? '').trim(),
                title: String(goal.title ?? '').trim(),
                weight: Number(goal.weight),
                horizon: String(goal.horizon ?? '').trim(),
                metric: String(goal.metric ?? '').trim(),
                target: goal.target === '' || goal.target === null || goal.target === undefined ? null : Number(goal.target),
              })),
            }),
          });
          const data = await response.json();
          if (data?.ok !== true) throw new Error(data?.message || 'save failed');
          setNotice(translate('settingsSaved'));
          if (typeof onSaved === 'function') onSaved();
        } catch (reason) {
          setError(String(reason?.message || reason));
        } finally {
          setSaving(false);
        }
      }

      // Reset every coefficient to the built-in default the Host reports. It is
      // staged only — the write still goes through Save, like any other edit.
      const resetScoring = () => {
        if (defaults?.scoring && Object.keys(defaults.scoring).length) setScoring({ ...defaults.scoring });
        setNotice(null);
      };

      // The Host ships the validator's ranges with its defaults, so an input's
      // min/max cannot drift from what the profile parser will accept.
      const scoringRange = (key) => (Array.isArray(defaults?.scoringRanges?.[key]) ? defaults.scoringRanges[key] : null);
      const alarmRange = Array.isArray(defaults?.behaviorRanges?.alarmDays) ? defaults.behaviorRanges.alarmDays : null;
      const capRange = Array.isArray(defaults?.behaviorRanges?.maxSnapshotChars) ? defaults.behaviorRanges.maxSnapshotChars : null;

      const scoreFields = [
        ['goalFactor', 'scoreGoalFactor'],
        ['leverageMax', 'scoreLeverageMax'],
        ['unlinked', 'scoreUnlinked'],
        ['urgentAt', 'scoreUrgentAt'],
        ['importantAt', 'scoreImportantAt'],
        ['focusHoursPerDay', 'scoreFocusHours'],
      ];
      const curveFields = [
        ['urgencyA', 'scoreUrgencyA'],
        ['urgencyB', 'scoreUrgencyB'],
        ['urgencyC', 'scoreUrgencyC'],
      ];
      const scoreInput = ([key, label]) =>
        h(
          'label',
          { key, style: styles.field },
          h('span', { style: styles.fieldLabel }, translate(label)),
          h('input', {
            style: styles.input,
            type: 'number',
            step: '0.05',
            ...(scoringRange(key) ? { min: scoringRange(key)[0], max: scoringRange(key)[1] } : null),
            value: scoring[key] ?? '',
            'data-lanes-score': key,
            onChange: (event) => setScoring((rows) => ({ ...rows, [key]: event.target.value })),
          }),
        );

      // Behaviour switches default to on when the profile has not written them.
      const behaviorFields = [
        ['injectPrompt', 'settingsBehaviorInject', 'settingsBehaviorInjectHint'],
        ['includeSnapshot', 'settingsBehaviorSnapshot', 'settingsBehaviorSnapshotHint'],
        ['deadlineAlarm', 'settingsBehaviorAlarm', 'settingsBehaviorAlarmHint'],
      ];
      const behaviorOn = (key) => behavior[key] !== false;
      const setBehaviorFlag = (key, on) => setBehavior((rows) => ({ ...rows, [key]: on === true }));
      const shownRoot = ledgerRoot || (typeof root === 'string' ? root : '');

      const settingsTabs = h(Segmented, {
        items: [
          { id: 'goals', label: translate('settingsTabGoals') },
          { id: 'scoring', label: translate('settingsTabScoring') },
          { id: 'appearance', label: translate('settingsTabAppearance') },
          { id: 'behavior', label: translate('settingsTabBehavior') },
          { id: 'data', label: translate('settingsTabData') },
        ],
        value: tab,
        onPick: setTab,
        dataAttr: 'data-lanes-settings-tab',
        label: translate('settingsTitle'),
        // Five labels in a narrow sidebar: the rail scrolls rather than wrapping.
        scroll: true,
      });

      const goalsPanel = h(
        'div',
        { style: styles.settingsSection, 'data-lanes-settings-panel': 'goals' },
        h('span', { style: styles.settingsSectionTitle }, translate('profileGoals')),
        h('div', { style: styles.settingsHint }, translate('settingsGoalsHint')),
        goals.map((goal, index) => {
          const row = Array.isArray(goalProgress) ? goalProgress.find((item) => item.id === String(goal.id ?? '')) : undefined;
          return h(
            'div',
            { key: index, style: styles.goalCard, 'data-lanes-profile-goal': String(index) },
            h(
              'div',
              { style: styles.goalCardHead },
              h('span', { style: styles.fieldLabel }, `#${index + 1} · ${translate('profileGoalTitle')}`),
              h('button', { type: 'button', style: styles.danger, title: translate('profileRemove'), 'data-lanes-goal-remove': String(index), onClick: () => removeGoal(index) }, '×'),
            ),
            // How far this goal has actually come, from the projection's rollup:
            // review and archived count as done, a goal with no task reads 0%.
            row
              ? h(
                  'div',
                  { style: styles.goalSpan, 'data-lanes-goal-progress': row.id },
                  h(
                    'div',
                    { style: styles.goalBarHead },
                    h('span', { style: styles.fieldLabel }, translate('goalProgressLabel').replace('{done}', String(row.done)).replace('{total}', String(row.total))),
                    h(
                      'span',
                      { style: styles.fieldLabel },
                      `${typeof row.percent === 'number' ? row.percent : Math.round(row.ratio * 100)}%${row.target != null ? ` / ${row.target}%` : ''}${row.met ? ` · ${translate('goalMet')}` : row.overdue ? ` · ${translate('goalOverdue')}` : ''}`,
                    ),
                  ),
                  h(
                    'div',
                    { style: styles.goalBarTrack, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': typeof row.percent === 'number' ? row.percent : Math.round(row.ratio * 100) },
                    h('div', { style: { ...styles.goalBarFill, width: `${typeof row.percent === 'number' ? row.percent : Math.round(row.ratio * 100)}%` } }),
                  ),
                )
              : null,
            h(
              'label',
              { style: styles.field },
              h('span', { style: styles.fieldLabel }, translate('profileGoalId')),
              h('input', { style: styles.input, value: goal.id ?? '', placeholder: 'g-career', 'data-lanes-goal-id': String(index), onChange: (event) => updateGoal(index, { id: event.target.value }) }),
            ),
            h(
              'label',
              { style: styles.field },
              h('span', { style: styles.fieldLabel }, translate('profileGoalWeight')),
              h('input', { style: styles.input, type: 'number', min: 0, max: 100, value: goal.weight ?? 50, 'data-lanes-goal-weight': String(index), onChange: (event) => updateGoal(index, { weight: event.target.value }) }),
            ),
            h(
              'label',
              { style: styles.goalSpan },
              h('span', { style: styles.fieldLabel }, translate('profileGoalTitle')),
              h('input', { style: styles.input, value: goal.title ?? '', 'data-lanes-goal-title': String(index), onChange: (event) => updateGoal(index, { title: event.target.value }) }),
            ),
            h(
              'label',
              { style: styles.goalSpan },
              h('span', { style: styles.fieldLabel }, translate('profileGoalHorizon')),
              h('input', { style: styles.input, value: goal.horizon ?? '', placeholder: '2027-06-30 / 6 months', 'data-lanes-goal-horizon': String(index), onChange: (event) => updateGoal(index, { horizon: event.target.value }) }),
            ),
            h(
              'label',
              { style: styles.goalSpan },
              h('span', { style: styles.fieldLabel }, translate('profileGoalMetric')),
              h('input', { style: styles.input, value: goal.metric ?? '', placeholder: translate('profileGoalMetricPlaceholder'), 'data-lanes-goal-metric': String(index), onChange: (event) => updateGoal(index, { metric: event.target.value }) }),
            ),
            h(
              'label',
              { style: styles.field },
              h('span', { style: styles.fieldLabel }, translate('profileGoalTarget')),
              h('input', { style: styles.input, type: 'number', min: 0, max: 100, value: goal.target ?? '', 'data-lanes-goal-target': String(index), onChange: (event) => updateGoal(index, { target: event.target.value }) }),
            ),
          );
        }),
        h('button', { type: 'button', style: { ...styles.secondary, alignSelf: 'flex-start' }, 'data-lanes-goal-add': '', onClick: addGoal }, translate('profileAddGoal')),
      );

      const scoringPanel = h(
        'div',
        { style: styles.settingsSection, 'data-lanes-settings-panel': 'scoring' },
        h('span', { style: styles.settingsSectionTitle }, translate('settingsPolicy')),
        h('div', { style: styles.settingsHint }, translate('settingsPolicyHint')),
        h(
          'label',
          { style: styles.field },
          h('span', { style: styles.fieldLabel }, translate('profileAbout')),
          h('textarea', {
            style: { ...styles.input, minHeight: '52px', resize: 'vertical' },
            value: about,
            'data-lanes-profile-about': '',
            onChange: (event) => setAbout(event.target.value),
          }),
        ),
        h(
          'div',
          { style: styles.field },
          h(
            'div',
            { style: styles.settingsSubhead },
            h('span', null, translate('profileScoring')),
            h('button', { type: 'button', style: styles.detailBack, 'data-lanes-score-reset': '', onClick: resetScoring }, translate('settingsResetScoring')),
          ),
          h('div', { style: styles.scoreGrid }, scoreFields.map(scoreInput)),
          h('span', { style: styles.fieldLabel }, translate('settingsAdvanced')),
          h('div', { style: styles.scoreGrid }, curveFields.map(scoreInput)),
        ),
        h(
          'label',
          { style: styles.field },
          h('span', { style: styles.fieldLabel }, translate('profileCreed')),
          h('textarea', {
            style: { ...styles.input, minHeight: '76px', resize: 'vertical' },
            value: creed,
            'data-lanes-profile-creed': '',
            onChange: (event) => setCreed(event.target.value),
          }),
        ),
      );

      // Show the exact section the host injects — same function the prompt uses,
      // fetched from /lanes/section — so the toggles above can be judged by their
      // real output instead of guessed at.
      const doPreview = async () => {
        setPreview({ phase: 'loading', text: '', message: '' });
        try {
          const response = await fetch('/lanes/section', { headers: { accept: 'application/json' } });
          const data = await response.json().catch(() => ({}));
          if (data?.ok !== true) throw new Error(data?.message || 'preview failed');
          if (data.enabled === false) {
            setPreview({ phase: 'ready', text: '', message: translate('previewDisabled') });
            return;
          }
          setPreview({ phase: 'ready', text: typeof data.text === 'string' ? data.text : '', message: '' });
        } catch (reason) {
          setPreview({ phase: 'error', text: '', message: String(reason?.message || reason) });
        }
      };

      const behaviorPanel = h(
        'div',
        { style: styles.settingsSection, 'data-lanes-settings-panel': 'behavior' },
        h('span', { style: styles.settingsSectionTitle }, translate('settingsTabBehavior')),
        h('div', { style: styles.settingsHint }, translate('settingsBehaviorNote')),
        behaviorFields.map(([key, label, hint]) =>
          h(
            'label',
            { key, style: styles.switchRow, 'data-lanes-behavior': key },
            h('input', {
              type: 'checkbox',
              role: 'switch',
              checked: behaviorOn(key),
              'data-lanes-behavior-toggle': key,
              onChange: (event) => setBehaviorFlag(key, event.target.checked),
            }),
            h(
              'span',
              { style: styles.switchText },
              h('span', { style: styles.switchLabel }, translate(label)),
              h('span', { style: styles.settingsHint }, translate(hint)),
            ),
          ),
        ),
        h(
          'label',
          { style: styles.field, 'data-lanes-behavior-alarm-days-label': '' },
          h('span', { style: styles.fieldLabel }, translate('settingsBehaviorAlarmDays')),
          h('input', {
            style: styles.input,
            type: 'number',
            ...(alarmRange ? { min: alarmRange[0], max: alarmRange[1] } : null),
            step: 1,
            value: behavior.alarmDays ?? defaults?.behavior?.alarmDays ?? '',
            'data-lanes-behavior-alarm-days': '',
            onChange: (event) => setBehavior((rows) => ({ ...rows, alarmDays: event.target.value })),
          }),
          h('span', { style: styles.settingsHint }, translate('settingsBehaviorAlarmDaysHint')),
        ),
        h(
          'label',
          { style: styles.field, 'data-lanes-behavior-max-label': '' },
          h('span', { style: styles.fieldLabel }, translate('settingsBehaviorCap')),
          h('input', {
            style: styles.input,
            type: 'number',
            ...(capRange ? { min: capRange[0], max: capRange[1] } : null),
            step: 100,
            value: behavior.maxSnapshotChars ?? defaults?.behavior?.maxSnapshotChars ?? '',
            'data-lanes-behavior-max': '',
            onChange: (event) => setBehavior((rows) => ({ ...rows, maxSnapshotChars: event.target.value })),
          }),
          h('span', { style: styles.settingsHint }, translate('settingsBehaviorCapHint')),
        ),
        h(
          'div',
          { style: styles.field, 'data-lanes-preview': '' },
          h('span', { style: styles.fieldLabel }, translate('settingsPreview')),
          h(
            'button',
            {
              type: 'button',
              style: { ...styles.secondary, alignSelf: 'flex-start' },
              'data-lanes-preview-open': '',
              disabled: preview.phase === 'loading',
              onClick: doPreview,
            },
            preview.phase === 'loading' ? translate('previewLoading') : translate('previewSnapshot'),
          ),
          h('span', { style: styles.settingsHint }, translate('settingsPreviewHint')),
          preview.phase === 'error'
            ? h('div', { style: { ...styles.settingsHint, color: TONE.error }, 'data-lanes-preview-error': '' }, `${translate('previewFailed')}: ${preview.message}`)
            : null,
          preview.phase === 'ready'
            ? h(
                'pre',
                { style: { ...styles.editorProgress, maxHeight: '260px' }, 'data-lanes-preview-text': '' },
                preview.text || preview.message,
              )
            : null,
        ),
      );

      // Data safety: a JSON export the browser downloads, and a one-click
      // timestamped backup written next to the ledger. No dependencies — both
      // go through the host, never through the browser's own storage.
      const doExport = async () => {
        setExporting(true);
        setError(null);
        try {
          const response = await fetch('/lanes/export', { headers: { accept: 'application/json' } });
          const data = await response.json().catch(() => ({}));
          if (data?.ok !== true) throw new Error(data?.message || 'export failed');
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `lanes-ledger-${String(data.exportedAt || '').replace(/[: ]/g, '-')}.json`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
        } catch (reason) {
          setError(`${translate('exportFailed')}: ${reason?.message || reason}`);
        } finally {
          setExporting(false);
        }
      };
      const doBackup = async () => {
        setBacking(true);
        setError(null);
        setNotice(null);
        try {
          const response = await fetch('/lanes/backup', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: '{}' });
          const data = await response.json().catch(() => ({}));
          if (data?.ok !== true) throw new Error(data?.message || 'backup failed');
          setNotice(`${translate('backedUp')} ${data.path}`);
        } catch (reason) {
          setError(`${translate('backupFailed')}: ${reason?.message || reason}`);
        } finally {
          setBacking(false);
        }
      };

      const dataPanel = h(
        'div',
        { style: styles.settingsSection, 'data-lanes-settings-panel': 'data' },
        h('span', { style: styles.settingsSectionTitle }, translate('settingsData')),
        h(
          'div',
          { style: styles.dataRow },
          h('span', { style: styles.fieldLabel }, translate('settingsLedgerRoot')),
          h('span', { style: styles.mono, title: shownRoot }, shownRoot || '—'),
          h(
            'button',
            {
              type: 'button',
              style: styles.detailBack,
              'data-lanes-settings-reload': '',
              onClick: () => {
                setReloadTick((tick) => tick + 1);
                if (typeof onRefresh === 'function') onRefresh();
              },
            },
            translate('settingsReload'),
          ),
        ),
        h(
          'div',
          { style: styles.dataRow, 'data-lanes-data-actions': '' },
          h('button', { type: 'button', style: styles.secondary, 'data-lanes-export': '', disabled: exporting === true, onClick: doExport }, exporting === true ? translate('exporting') : translate('exportData')),
          h('button', { type: 'button', style: styles.secondary, 'data-lanes-backup': '', disabled: backing === true, onClick: doBackup }, backing === true ? translate('backingUp') : translate('backupNow')),
        ),
      );

      // Appearance: one row per colour role. Each row shows the effective
      // colour, a dropdown of host theme tokens plus a "custom" hex picker, and
      // a reset that drops the override so the theme default returns.
      const isHex = (value) => typeof value === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(value);
      const tokenLabel = (token) => {
        const hit = /^var\(--dsw-alias-(.+)\)$/.exec(token);
        return hit ? hit[1].replace(/^state-/, '').replace(/-/g, ' ') : token;
      };
      const setColor = (key, value) =>
        setColors((rows) => {
          const next = { ...rows };
          if (value === undefined || value === null || value === '') delete next[key];
          else next[key] = value;
          return next;
        });
      const colorRow = (group, role) => {
        const key = `${group}.${role}`;
        const override = colors[key];
        const effective = override || DEFAULT_PALETTE[group][role];
        const isToken = override !== undefined && THEME_TOKENS.includes(override);
        const selectValue = override === undefined ? '' : isToken ? override : '__custom';
        const showHex = override !== undefined && !isToken;
        return h(
          'div',
          { key, style: styles.colorRow, 'data-lanes-color': key },
          h('span', { style: { ...styles.colorSwatch, background: effective }, 'data-lanes-color-swatch': key }),
          h('span', { style: styles.colorLabel }, translate(COLOR_ROLE_LABEL[group][role])),
          h(
            'select',
            {
              style: styles.colorSelect,
              value: selectValue,
              'data-lanes-color-token': key,
              onChange: (event) => {
                const value = event.target.value;
                if (value === '') setColor(key, undefined);
                else if (value === '__custom') setColor(key, isHex(override) ? override : '#3b82f6');
                else setColor(key, value);
              },
            },
            h('option', { value: '' }, translate('colorUseDefault')),
            THEME_TOKENS.map((token) => h('option', { key: token, value: token }, tokenLabel(token))),
            h('option', { value: '__custom' }, translate('colorCustom')),
          ),
          showHex
            ? h('input', {
                type: 'color',
                style: styles.colorPicker,
                value: isHex(override) ? override : '#3b82f6',
                'data-lanes-color-hex': key,
                onChange: (event) => setColor(key, event.target.value),
              })
            : null,
          h('button', { type: 'button', style: styles.detailBack, 'data-lanes-color-reset': key, onClick: () => setColor(key, undefined) }, translate('colorReset')),
        );
      };
      const appearancePanel = h(
        'div',
        { style: styles.settingsSection, 'data-lanes-settings-panel': 'appearance' },
        h('span', { style: styles.settingsSectionTitle }, translate('settingsTabAppearance')),
        h('div', { style: styles.settingsHint }, translate('settingsAppearanceHint')),
        COLOR_GROUPS.map(([group, titleKey, roles]) =>
          h(
            'div',
            { key: group, style: styles.colorGroup },
            h('div', { style: styles.settingsSubhead }, h('span', null, translate(titleKey))),
            roles.map((role) => colorRow(group, role)),
          ),
        ),
        h('button', { type: 'button', style: { ...styles.secondary, alignSelf: 'flex-start' }, 'data-lanes-color-reset-all': '', onClick: () => setColors({}) }, translate('settingsAppearanceResetAll')),
      );

      const activePanel = tab === 'goals' ? goalsPanel : tab === 'scoring' ? scoringPanel : tab === 'appearance' ? appearancePanel : tab === 'behavior' ? behaviorPanel : dataPanel;

      return h(
        'div',
        { style: styles.settingsPage, 'data-lanes-settings': '' },
        h(ViewHeader, {
          title: translate('settingsTitle'),
          // Embedded in DSH's own Settings dialog there is nothing to go back to,
          // so the back control is omitted rather than disabled.
          onBack: embedded === true ? undefined : onClose,
          backLabel: translate('settingsBack'),
          backAttr: 'data-lanes-settings-back',
          dataAttr: 'data-lanes-settings-head',
        }),
        error !== null
          ? h('div', { style: { ...styles.note, color: TONE.error }, 'data-lanes-settings-error': '' }, `${translate('profileSaveFailed')}: ${error}`)
          : null,
        notice !== null
          ? h('div', { style: styles.note, 'data-lanes-settings-saved': '' }, notice)
          : null,
        h(
          'div',
          { style: { flexShrink: 0 }, 'data-lanes-settings-tabs': '' },
          settingsTabs,
        ),
        h(
          'div',
          { style: styles.settingsBody },
          loading ? h('div', { style: styles.note }, translate('loading')) : activePanel,
        ),
        h(
          'div',
          { style: styles.settingsActions },
          embedded === true
            ? null
            : h('button', { type: 'button', style: styles.secondary, onClick: onClose }, translate('profileCancel')),
          h('button', { type: 'button', style: { ...styles.primary, opacity: saving ? 0.6 : 1 }, disabled: saving, 'data-lanes-profile-save': '', onClick: save }, saving ? translate('profileSaving') : translate('profileSave')),
        ),
      );
    }

    // The same settings page is also a section in DSH's own Settings dialog, so
    // the ledger's parameters are reachable without opening the sidebar panel.
    // The shell renders it with a `close` callback and owns the surrounding chrome.

    function LanesSettingsSection({ close }) {
      return h(SettingsView, { embedded: true, onClose: typeof close === 'function' ? close : () => {} });
    }

    // Task editor: the only in-panel path that rewrites a task's frontmatter and
    // its body sections. Every write goes through the same store functions the
    // tools use, so the index and queue never drift from the files.

    function TaskEditorView({ slug, onClose, onSaved, tasks = [] }) {
      const create = !slug;
      const [loading, setLoading] = React.useState(create === false);
      const [error, setError] = React.useState(null);
      const [notice, setNotice] = React.useState(null);
      const [saving, setSaving] = React.useState(false);
      const [form, setForm] = React.useState({
        slug: '', title: '', description: '', status: 'todo', line: '', deadline: '', dueTime: '', repeat: '', judge: '', kind: '', parent: '',
        priority: '', urgency: '', importance: '', effortHuman: '', effortAi: '', aiDoable: true, matrixHidden: false,
        goals: '',
      });
      const [sections, setSections] = React.useState({ goal: '', subtasks: [], acceptance: '', blocker: '', review: '', progress: '', schedule: '' });
      const [milestones, setMilestones] = React.useState([]);
      const [derived, setDerived] = React.useState(null);
      const [templates, setTemplates] = React.useState([]);
      // A new task starts as four fields; everything else is one click away.
      // The one-line box at the top parses the same `#lane @date !effort` DSL the
      // old quick-add used, and just fills these fields instead of saving blind.
      const [moreOpen, setMoreOpen] = React.useState(false);
      const [quickLine, setQuickLine] = React.useState('');
      const [quickNote, setQuickNote] = React.useState(null);

      React.useEffect(() => {
        if (create) {
          setLoading(false);
          return undefined;
        }
        let alive = true;
        fetch(`${TASK_ROUTE}?slug=${encodeURIComponent(slug)}`, { headers: { accept: 'application/json' } })
          .then((response) => response.json())
          .then((data) => {
            if (!alive) return;
            if (data?.ok !== true) throw new Error(data?.message || translate('editorLoadFailed'));
            const meta = data.meta ?? {};
            const [dueDay, dueClock] = String(meta.deadline ?? '').split(/[ T]/);
            setForm({
              slug: data.slug ?? slug,
              title: meta.title ?? '',
              description: meta.description ?? '',
              status: meta.status ?? 'todo',
              line: meta.line ?? '',
              deadline: dueDay ?? '',
              dueTime: dueClock ?? '',
              repeat: meta.repeat ?? '',
              judge: meta.judge ?? '',
              kind: meta.kind ?? '',
              parent: meta.parent ?? '',
              priority: meta.priority ?? '',
              urgency: meta.urgency ?? '',
              importance: meta.importance ?? '',
              effortHuman: meta.effortHuman ?? '',
              effortAi: meta.effortAi ?? '',
              aiDoable: meta.aiDoable !== false,
              matrixHidden: meta.matrixHidden === true,
              goals: Array.isArray(meta.goals) ? meta.goals.join(', ') : '',
            });
            setSections({
              goal: data.sections?.goal ?? '',
              subtasks: Array.isArray(data.sections?.subtasks) ? data.sections.subtasks : [],
              acceptance: data.sections?.acceptance ?? '',
              blocker: data.sections?.blocker ?? '',
              review: data.sections?.review ?? '',
              progress: data.sections?.progress ?? '',
              schedule: Array.isArray(data.sections?.schedule) ? data.sections.schedule.map((rule) => rule.line ?? '').filter(Boolean).join('\n') : '',
            });
            setMilestones(Array.isArray(data.sections?.milestones) ? data.sections.milestones : []);
            setDerived(data.derived ?? null);
            setLoading(false);
          })
          .catch((reason) => {
            if (!alive) return;
            setError(String(reason?.message || reason));
            setLoading(false);
          });
        return () => { alive = false; };
      }, [slug, create]);

      const setField = (key, value) => setForm((rows) => ({ ...rows, [key]: value }));
      const setSection = (key, value) => setSections((rows) => ({ ...rows, [key]: value }));

      // Templates pre-fill a brand-new task's goal / subtasks / acceptance.
      React.useEffect(() => {
        if (!create) return undefined;
        const lang = typeof document !== 'undefined' && /^zh/i.test(document?.documentElement?.lang || '') ? 'zh' : 'en';
        let alive = true;
        fetch(`/lanes/templates?lang=${lang}`, { headers: { accept: 'application/json' } })
          .then((response) => response.json())
          .then((data) => { if (alive && data?.ok === true) setTemplates(Array.isArray(data.templates) ? data.templates : []); })
          .catch(() => {});
        return () => { alive = false; };
      }, [create]);
      const applyTemplate = (id) => {
        const tpl = templates.find((item) => item.id === id);
        if (!tpl) return;
        setForm((rows) => ({ ...rows, line: tpl.line || rows.line }));
        setSections((rows) => ({
          ...rows,
          goal: tpl.goal || rows.goal,
          acceptance: tpl.acceptance || rows.acceptance,
          subtasks: Array.isArray(tpl.subtasks) ? tpl.subtasks.map((text) => ({ done: false, text })) : rows.subtasks,
        }));
      };
      const setSubtask = (index, patch) => setSections((rows) => ({ ...rows, subtasks: rows.subtasks.map((item, at) => (at === index ? { ...item, ...patch } : item)) }));
      const addSubtask = () => setSections((rows) => ({ ...rows, subtasks: [...rows.subtasks, { done: false, text: '' }] }));
      const removeSubtask = (index) => setSections((rows) => ({ ...rows, subtasks: rows.subtasks.filter((_, at) => at !== index) }));
      const setMilestone = (index, patch) => setMilestones((rows) => rows.map((m, at) => (at === index ? { ...m, ...patch } : m)));
      const addMilestone = () => setMilestones((rows) => [...rows, { date: '', title: '', done: false }]);
      const removeMilestone = (index) => setMilestones((rows) => rows.filter((_, at) => at !== index));

      // Parse the one-line box and fill the fields below. It never saves on its
      // own: the owner sees the parsed result in the form and confirms.
      const applyQuick = () => {
        const raw = String(quickLine ?? '').trim();
        if (!raw) return;
        try {
          const parsed = parseQuickAdd(raw);
          setForm((rows) => ({
            ...rows,
            title: parsed.title,
            line: parsed.line ?? rows.line,
            deadline: parsed.deadline ? parsed.deadline.slice(0, 10) : rows.deadline,
            dueTime: parsed.deadline && parsed.deadline.length > 10 ? parsed.deadline.slice(11, 16) : rows.dueTime,
            effortHuman: Number.isFinite(parsed.effortHuman) ? String(parsed.effortHuman) : rows.effortHuman,
          }));
          setQuickNote(translate('newTaskQuickFill'));
          setQuickLine('');
        } catch (reason) {
          setQuickNote(String(reason?.message ?? reason));
        }
      };

      async function save() {
        // A task without a title has no slug and nothing to show on the board;
        // refuse it here rather than round-tripping to the ledger.
        if (!String(form.title ?? '').trim()) {
          setError(translate('editorTitleRequired'));
          return;
        }
        setSaving(true);
        setError(null);
        setNotice(null);
        try {
          const num = (value) => (value === '' || value === null || value === undefined ? null : Number(value));
          const meta = {
            title: form.title.trim(),
            description: form.description.trim() || null,
            line: form.line || null,
            deadline: form.deadline.trim() ? `${form.deadline.trim()}${form.dueTime ? ` ${form.dueTime}` : ''}` : null,
            repeat: form.repeat || null,
            judge: form.judge.trim() || null,
            kind: form.kind.trim() || null,
            parent: form.parent.trim() || null,
            priority: form.priority || null,
            urgency: num(form.urgency),
            importance: num(form.importance),
            effortHuman: num(form.effortHuman),
            effortAi: num(form.effortAi),
            aiDoable: form.aiDoable === true,
            // Send `matrixHidden` only when it is true. Writing an explicit
            // `false` would override the derived `recurring` rule and pin a
            // course back into the matrix on every editor save; `null` clears a
            // stored value (an explicit unhide the owner can still make from
            // the matrix toggle).
            matrixHidden: form.matrixHidden === true ? true : null,
            goals: form.goals.split(',').map((s) => s.trim()).filter(Boolean),
          };
          const list = milestones
            .filter((m) => String(m.date ?? '').trim() || String(m.title ?? '').trim())
            .map((m) => ({ date: String(m.date).trim(), title: String(m.title).trim(), done: m.done === true }));
          const payload = {
            // A new task's slug comes from its title; the owner never types one.
            slug: create ? (form.slug.trim() || quickSlug(form.title.trim())) : slug,
            meta,
            status: form.status,
            sections: { goal: sections.goal, acceptance: sections.acceptance, blocker: sections.blocker, review: sections.review, subtasks: sections.subtasks },
            schedule: String(sections.schedule ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
            milestones: list,
          };
          const response = await fetch(create ? CREATE_ROUTE : TASK_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await response.json().catch(() => ({}));
          if (data?.ok !== true) throw new Error(data?.message || (create ? translate('editorCreateFailed') : translate('editorSaveFailed')));
          setNotice(translate('editorSaved'));
          if (typeof onSaved === 'function') onSaved();
          if (create) {
            if (typeof onClose === 'function') onClose();
          } else if (data.task) {
            setDerived(data.task.derived ?? null);
            setMilestones(Array.isArray(data.task.sections?.milestones) ? data.task.sections.milestones : []);
            setForm((rows) => ({ ...rows, status: data.task.meta?.status ?? rows.status }));
          }
        } catch (reason) {
          setError(String(reason?.message || reason));
        } finally {
          setSaving(false);
        }
      }

      const field = (key, labelKey, extra = {}) =>
        h(
          'label',
          { key, style: { ...styles.field, ...(extra.span ? styles.editorSpan : null) } },
          h('span', { style: styles.fieldLabel }, translate(labelKey)),
          h('input', {
            style: styles.input,
            type: extra.type ?? 'text',
            value: form[key] ?? '',
            placeholder: extra.placeholder ?? '',
            step: extra.step,
            onChange: (event) => setField(key, event.target.value),
            'data-lanes-field': key,
          }),
        );

      const select = (key, labelKey, options) =>
        h(
          'label',
          { key, style: styles.field },
          h('span', { style: styles.fieldLabel }, translate(labelKey)),
          h(
            'select',
            { style: styles.input, value: form[key] ?? '', onChange: (event) => setField(key, event.target.value), 'data-lanes-field': key },
            options.map(([value, text]) => h('option', { key: value, value }, text)),
          ),
        );

      const area = (key, labelKey, rowsN = 3) =>
        h(
          'label',
          { key, style: styles.field },
          h('span', { style: styles.fieldLabel }, translate(labelKey)),
          h('textarea', {
            style: { ...styles.input, minHeight: `${rowsN * 16}px`, resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.45' },
            value: sections[key] ?? '',
            onChange: (event) => setSection(key, event.target.value),
            'data-lanes-section-field': key,
          }),
        );

      // A parent is a real ledger reference, not a free-form label: offer every
      // active task, with courses first because a course is the common parent
      // for an exam, a reading or a lab. The current value stays selectable even
      // when its parent was archived and is no longer in the live list.
      const parentChoices = (() => {
        const rows = [];
        const seen = new Set();
        for (const item of Array.isArray(tasks) ? tasks : []) {
          if (!item?.slug || item.slug === slug) continue;
          const name = `${item.title ?? ''}`.trim() || `${item.description ?? ''}`.trim() || item.slug;
          rows.push([item.slug, `${item.kind === 'course' ? `${translate('kindCourse')} · ` : ''}${name} (${item.slug})`, item.kind === 'course' ? 0 : 1]);
          seen.add(item.slug);
        }
        if (form.parent && !seen.has(form.parent)) rows.push([form.parent, form.parent, 2]);
        rows.sort((a, b) => a[2] - b[2] || String(a[1]).localeCompare(String(b[1])));
        return [['', '—'], ...rows.map(([value, text]) => [value, text])];
      })();

      const head = h(ViewHeader, {
        title: translate(create ? 'editorCreateTitle' : 'editorEditTitle'),
        onBack: onClose,
        backAttr: 'data-lanes-editor-back',
        dataAttr: 'data-lanes-editor-head',
      });

      if (loading) return h('div', { style: styles.shell, 'data-lanes-panel': '' }, head, h('div', { style: styles.note }, translate('loading')));

      const derivedText = derived
        ? [derived.priority, typeof derived.daysLeft === 'number' ? relativeDue(derived.daysLeft) : ''].filter(Boolean).join(' · ')
        : '';

      // Advisory SMART readiness from the task's own facts (derived server-side,
      // never a stored score). Shown only for an existing task; a new one has no
      // readiness yet.
      const readinessText =
        derived && derived.readiness
          ? (() => {
              const r = derived.readiness;
              const labels = (r.missing || []).map((key) =>
                translate('smart' + key.charAt(0).toUpperCase() + key.slice(1)),
              );
              const tail = labels.length
                ? `${translate('smartMissing')}${labels.join(translate('smartSep'))}`
                : translate('smartReady');
              return `${translate('smartReadiness')} ${r.score}/${r.total} · ${tail}`;
            })()
          : '';

      // A new task is four fields plus one disclosure. Everything an owner
      // rarely sets at creation (status, repeat, judge, hand-typed scores) lives
      // under "More options", so the common case is title → save. Editing an
      // existing task keeps the full form below unchanged.
      const newTaskDeadline = h(
        'label',
        { style: styles.field },
        h('span', { style: styles.fieldLabel }, translate('editorDeadline')),
        h(
          'span',
          { style: { display: 'flex', gap: '4px', alignItems: 'center' } },
          h('input', {
            style: { ...styles.input, flex: '1 1 auto', minWidth: 0 },
            type: 'date',
            value: form.deadline ?? '',
            onChange: (event) => setField('deadline', event.target.value),
            'data-lanes-field': 'deadline',
          }),
          h('input', {
            style: { ...styles.input, width: '92px', flexShrink: 0 },
            type: 'time',
            value: form.dueTime ?? '',
            onChange: (event) => setField('dueTime', event.target.value),
            'data-lanes-field': 'dueTime',
          }),
        ),
      );
      const newTaskBody = [
        h(
          'div',
          { style: styles.editorSection, 'data-lanes-new-quick': '' },
          h('div', { style: styles.editorSectionTitle }, h('span', null, translate('newTaskQuick'))),
          h(
            'div',
            { style: { display: 'flex', gap: '6px' } },
            h('input', {
              style: { ...styles.input, flex: '1 1 auto', minWidth: 0 },
              value: quickLine,
              placeholder: translate('newTaskQuickPlaceholder'),
              'data-lanes-quick-input': '',
              onChange: (event) => setQuickLine(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applyQuick();
                }
              },
            }),
            h('button', { type: 'button', style: { ...styles.secondary, ...styles.btnSm }, disabled: !quickLine.trim(), 'data-lanes-quick-apply': '', onClick: applyQuick }, translate('newTaskQuickApply')),
          ),
          quickNote ? h('div', { style: styles.settingsHint, 'data-lanes-quick-note': '' }, quickNote) : null,
        ),
        h('div', { style: styles.settingsHint }, translate('newTaskHint')),
        h(
          'div',
          { style: styles.editorGrid },
          field('title', 'editorTitleField', { span: true }),
          select('line', 'editorLine', [['', '—'], ['graded', translate('laneGraded')], ['main', translate('laneMain')], ['creative', translate('laneCreative')], ['explore', translate('laneExplore')]]),
          newTaskDeadline,
          field('effortHuman', 'editorEffortHuman', { type: 'number', step: '0.5' }),
        ),
        h(
          'button',
          {
            type: 'button',
            style: { ...styles.secondary, ...styles.btnSm, alignSelf: 'flex-start', marginTop: '2px' },
            'data-lanes-new-more': '',
            'aria-expanded': moreOpen ? 'true' : 'false',
            onClick: () => setMoreOpen((open) => !open),
          },
          `${moreOpen ? '▾' : '▸'} ${translate('newTaskMore')}`,
        ),
        moreOpen
          ? h(
              'div',
              { style: styles.editorGrid, 'data-lanes-new-more-fields': '' },
              field('description', 'editorDescription', { span: true }),
              select('status', 'editorStatus', ORDER.map((state) => [state, translate(state)])),
              select('repeat', 'editorRepeat', [['', '—'], ['daily', 'daily'], ['weekly', 'weekly'], ['monthly', 'monthly']]),
              field('judge', 'editorJudge'),
              field('kind', 'editorKind'),
              select('parent', 'editorParent', parentChoices),
              field('priority', 'editorPriority', { placeholder: translate('editorNoPriority') }),
              field('effortAi', 'editorEffortAi', { type: 'number', step: '0.5' }),
              field('urgency', 'editorUrgency', { type: 'number', step: '1' }),
              field('importance', 'editorImportance', { type: 'number', step: '1' }),
              field('goals', 'editorGoals', { span: true }),
              templates.length
                ? h(
                    'label',
                    { style: { ...styles.field, ...styles.editorSpan } },
                    h('span', { style: styles.fieldLabel }, translate('editorTemplate')),
                    h(
                      'select',
                      { style: styles.input, 'data-lanes-template-select': '', defaultValue: '', onChange: (event) => applyTemplate(event.target.value) },
                      h('option', { value: '' }, '—'),
                      templates.map((tpl) => h('option', { key: tpl.id, value: tpl.id }, tpl.name)),
                    ),
                  )
                : null,
              area('goal', 'editorGoal', 2),
            )
          : null,
      ];

      return h(
        'div',
        { style: styles.shell, 'data-lanes-panel': '', 'data-lanes-editor': create ? 'new' : slug },
        head,
        notice ? h('div', { style: styles.editorNotice, 'data-lanes-editor-notice': '' }, notice) : null,
        error ? h('div', { style: styles.editorError, 'data-lanes-editor-error': '' }, error) : null,
        h(
          'div',
          { style: styles.editorBody },
          create ? newTaskBody : null,
          create ? null : [
          h(
            'div',
            { style: styles.editorGrid },
            create
              ? field('slug', 'editorSlug', { span: true, placeholder: 'rebuild-store' })
              : h(
                  'label',
                  { style: { ...styles.field, ...styles.editorSpan } },
                  h('span', { style: styles.fieldLabel }, translate('editorSlug')),
                  h('span', { style: styles.mono, title: form.slug }, form.slug),
                ),
            create && templates.length
              ? h(
                  'label',
                  { style: { ...styles.field, ...styles.editorSpan } },
                  h('span', { style: styles.fieldLabel }, translate('editorTemplate')),
                  h(
                    'select',
                    { style: styles.input, 'data-lanes-template-select': '', defaultValue: '', onChange: (event) => applyTemplate(event.target.value) },
                    h('option', { value: '' }, '—'),
                    templates.map((tpl) => h('option', { key: tpl.id, value: tpl.id }, tpl.name)),
                  ),
                )
              : null,
            field('title', 'editorTitleField', { span: true }),
            field('description', 'editorDescription', { span: true }),
            select('status', 'editorStatus', ORDER.map((state) => [state, translate(state)])),
            select('line', 'editorLine', [['', '—'], ['graded', translate('laneGraded')], ['main', translate('laneMain')], ['creative', translate('laneCreative')], ['explore', translate('laneExplore')]]),
            h(
              'label',
              { style: styles.field },
              h('span', { style: styles.fieldLabel }, translate('editorDeadline')),
              h(
                'span',
                { style: { display: 'flex', gap: '4px', alignItems: 'center' } },
                h('input', {
                  style: { ...styles.input, flex: '1 1 auto', minWidth: 0 },
                  type: 'date',
                  value: form.deadline ?? '',
                  onChange: (event) => setField('deadline', event.target.value),
                  'data-lanes-field': 'deadline',
                }),
                h('input', {
                  style: { ...styles.input, width: '92px', flexShrink: 0 },
                  type: 'time',
                  value: form.dueTime ?? '',
                  onChange: (event) => setField('dueTime', event.target.value),
                  'data-lanes-field': 'dueTime',
                }),
              ),
            ),
            field('judge', 'editorJudge'),
            field('kind', 'editorKind'),
            select('parent', 'editorParent', parentChoices),
            select('repeat', 'editorRepeat', [['', '—'], ['daily', 'daily'], ['weekly', 'weekly'], ['monthly', 'monthly']]),
            field('priority', 'editorPriority', { placeholder: translate('editorNoPriority') }),
            h(
              'label',
              { style: styles.field },
              h('span', { style: styles.fieldLabel }, translate('editorAiDoable')),
              h('input', {
                type: 'checkbox',
                style: { ...styles.editorCheck, marginTop: '4px' },
                checked: form.aiDoable !== false,
                onChange: (event) => setField('aiDoable', event.target.checked),
                'data-lanes-field': 'aiDoable',
              }),
            ),
            h(
              'label',
              { style: styles.field },
              h('span', { style: styles.fieldLabel }, translate('editorMatrixHidden')),
              h('input', {
                type: 'checkbox',
                style: { ...styles.editorCheck, marginTop: '4px' },
                checked: form.matrixHidden === true,
                onChange: (event) => setField('matrixHidden', event.target.checked),
                'data-lanes-field': 'matrixHidden',
              }),
            ),
            field('urgency', 'editorUrgency', { type: 'number', step: '1' }),
            field('importance', 'editorImportance', { type: 'number', step: '1' }),
            field('effortHuman', 'editorEffortHuman', { type: 'number', step: '0.5' }),
            field('effortAi', 'editorEffortAi', { type: 'number', step: '0.5' }),
            field('goals', 'editorGoals', { span: true }),
          ),
          derivedText ? h('div', { style: styles.settingsHint, 'data-lanes-derived': '' }, derivedText) : null,
          readinessText
            ? h('div', { style: styles.settingsHint, 'data-lanes-readiness': '' }, readinessText)
            : null,
          area('goal', 'editorGoal', 2),
          h(
            'div',
            { style: styles.editorSection },
            h('div', { style: styles.editorSectionTitle }, h('span', null, translate('editorSubtasks'))),
            sections.subtasks.map((item, index) =>
              h(
                'div',
                { key: `s-${index}`, style: styles.editorRow },
                h('input', {
                  type: 'checkbox',
                  style: styles.editorCheck,
                  checked: item.done === true,
                  onChange: (event) => setSubtask(index, { done: event.target.checked }),
                  'data-lanes-subtask-done': index,
                }),
                h('input', {
                  type: 'text',
                  style: { ...styles.input, flex: '1 1 auto', minWidth: 0 },
                  value: item.text ?? '',
                  onChange: (event) => setSubtask(index, { text: event.target.value }),
                  'data-lanes-subtask-text': index,
                }),
                h('button', { type: 'button', style: styles.danger, title: translate('editorRemove'), onClick: () => removeSubtask(index) }, '×'),
              ),
            ),
            h('button', { type: 'button', style: styles.editorMini, onClick: addSubtask, 'data-lanes-subtask-add': '' }, translate('editorAddRow')),
          ),
          area('acceptance', 'editorAcceptance', 3),
          area('blocker', 'editorBlocker', 2),
          area('review', 'editorReview', 3),
          area('schedule', 'editorSchedule', 3),
          h(
            'div',
            { style: styles.editorSection, 'data-lanes-milestones': '' },
            h('div', { style: styles.editorSectionTitle }, h('span', null, translate('editorMilestones'))),
            milestones.map((m, index) =>
              h(
                'div',
                { key: `m-${index}`, style: styles.editorRow },
                h('input', {
                  type: 'checkbox',
                  style: styles.editorCheck,
                  checked: m.done === true,
                  onChange: (event) => setMilestone(index, { done: event.target.checked }),
                  'data-lanes-milestone-done': index,
                }),
                h('input', {
                  type: 'date',
                  style: styles.editorDate,
                  value: m.date ?? '',
                  onChange: (event) => setMilestone(index, { date: event.target.value }),
                  'data-lanes-milestone-date': index,
                }),
                h('input', {
                  type: 'text',
                  style: { ...styles.input, flex: '1 1 auto', minWidth: 0 },
                  value: m.title ?? '',
                  placeholder: translate('editorMilestoneTitle'),
                  onChange: (event) => setMilestone(index, { title: event.target.value }),
                  'data-lanes-milestone-title': index,
                }),
                h('button', { type: 'button', style: styles.danger, title: translate('editorRemove'), onClick: () => removeMilestone(index) }, '×'),
              ),
            ),
            h('button', { type: 'button', style: styles.editorMini, onClick: addMilestone, 'data-lanes-milestone-add': '' }, translate('editorAddRow')),
          ),
          h(
            'div',
            { style: styles.editorSection },
            h('div', { style: styles.editorSectionTitle }, h('span', null, translate('editorProgress'))),
            h('pre', { style: styles.editorProgress, 'data-lanes-progress': '' }, sections.progress || '—'),
          ),
          ],
        ),
        h(
          'div',
          { style: styles.editorBar },
          h('button', { type: 'button', style: styles.secondary, onClick: onClose }, translate('profileCancel')),
          h(
            'button',
            { type: 'button', style: { ...styles.primary, opacity: saving ? 0.6 : 1 }, disabled: saving === true, 'data-lanes-editor-save': '', onClick: save },
            saving === true ? translate('editorSaving') : translate('editorSave'),
          ),
        ),
      );
    }

    // Task board: what a task actually is — when its nodes are, what it links to,
    // where it came from and how far it has come. Editing is one action in the
    // header, not the only thing you can do with a task.
    // Read-only history: the archived records the board hides. It reads
    // GET /lanes/archive and expands a row's delivery fields inline. It never
    // writes, so a completed task cannot be silently reopened from here.

    function ArchiveView({ onClose, onRestored }) {
      const [state, setState] = React.useState({ phase: 'loading', items: [], message: '' });
      const [open, setOpen] = React.useState(null);
      const [busySlug, setBusySlug] = React.useState(null);
      const [failure, setFailure] = React.useState(null);
      React.useEffect(() => {
        let alive = true;
        fetch('/lanes/archive', { headers: { accept: 'application/json' } })
          .then((response) => response.json())
          .then((data) => {
            if (!alive) return;
            if (data?.ok !== true) throw new Error(data?.message || 'error');
            setState({ phase: 'ready', items: Array.isArray(data.items) ? data.items : [], trash: Array.isArray(data.trash) ? data.trash : [], message: '' });
          })
          .catch((reason) => {
            if (alive) setState({ phase: 'error', items: [], message: String(reason?.message || reason) });
          });
        return () => {
          alive = false;
        };
      }, []);
      const rows = state.items;
      // Body-level search over the archive (title / slug / body), served by
      // GET /lanes/search so the History list can find text, not just titles.
      const [query, setQuery] = React.useState('');
      const [hits, setHits] = React.useState(null);
      const [searching, setSearching] = React.useState(false);
      React.useEffect(() => {
        const q = query.trim();
        if (!q) { setHits(null); setSearching(false); return undefined; }
        let alive = true;
        setSearching(true);
        fetch(`/lanes/search?scope=archived&q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } })
          .then((response) => response.json())
          .then((data) => {
            if (!alive) return;
            if (data?.ok !== true) throw new Error(data?.message || 'error');
            setHits(Array.isArray(data.results) ? data.results : []);
          })
          .catch((reason) => {
            if (alive) setHits([{ kind: 'error', message: String(reason?.message || reason) }]);
          })
          .finally(() => { if (alive) setSearching(false); });
        return () => { alive = false; };
      }, [query]);
      // Single-level undo: put an archived record back on the board.
      const restore = React.useCallback(async (slug) => {
        setFailure(null);
        setBusySlug(slug);
        try {
          const response = await fetch('/lanes/task-restore', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ slug }),
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok || body.ok !== true) throw new Error(body.message ?? `HTTP ${response.status}`);
          setState((current) => ({ ...current, items: current.items.filter((item) => item.slug !== slug), trash: (current.trash ?? []).filter((item) => item.slug !== slug) }));
          setOpen(null);
          if (typeof onRestored === 'function') onRestored();
        } catch (reason) {
          setFailure(`${translate('historyRestoreFailed')}: ${reason?.message ?? reason}`);
        } finally {
          setBusySlug(null);
        }
      }, [onRestored]);
      return h(
        'div',
        { style: styles.shell, 'data-lanes-panel': '', 'data-lanes-archive': '' },
        h(ViewHeader, {
          title: translate('historyTitle'),
          subtitle: String(rows.length),
          onBack: onClose,
          backLabel: translate('historyBack'),
          backAttr: 'data-lanes-archive-back',
          dataAttr: 'data-lanes-archive-head',
          actions: h('input', {
            type: 'search',
            value: query,
            placeholder: translate('historySearch'),
            'aria-label': translate('historySearch'),
            'data-lanes-archive-search': '',
            style: { ...styles.searchInput, width: '160px', minWidth: 0 },
            onChange: (event) => setQuery(event.target.value),
          }),
        }),
        state.phase === 'loading'
          ? h('div', { style: styles.note }, translate('loading'))
          : state.phase === 'error'
            ? h('div', { style: { ...styles.note, color: TONE.error }, 'data-lanes-archive-error': '' }, `${translate('historyLoadFailed')}: ${state.message}`)
            : query.trim()
              ? searching
                ? h('div', { style: styles.note }, translate('loading'))
                : hits && hits.length > 0
                  ? h(
                      'ul',
                      { style: styles.list, 'data-lanes-search-results': '' },
                      hits.map((hit) =>
                        h(
                          'li',
                          { key: `${hit.kind}-${hit.slug}`, style: styles.item, 'data-lanes-search-hit': hit.slug },
                          h('div', { style: styles.itemTitle }, hit.title || hit.slug),
                          h('div', { style: styles.itemMeta }, h('span', { style: styles.slug }, hit.slug), hit.archived ? h('span', { style: styles.dueText }, hit.archived) : null),
                          hit.snippet ? h('div', { style: styles.materialNote }, hit.snippet) : null,
                        ),
                      ),
                    )
                  : h('div', { style: styles.emptyState, 'data-lanes-search-empty': '' }, h('div', null, translate('noMatch')))
              : rows.length === 0
              ? h('div', { style: styles.emptyState, 'data-lanes-archive-empty': '' }, h('div', null, translate('historyEmpty')))
              : h(
                  'ul',
                  { style: styles.list, 'data-lanes-archive-list': '' },
                  rows.map((item) =>
                    h(
                      'li',
                      { key: item.slug, style: styles.item, 'data-lanes-archive-row': item.slug },
                      h(
                        'button',
                        { type: 'button', style: styles.sectionToggle, 'data-lanes-archive-toggle': item.slug, onClick: () => setOpen(open === item.slug ? null : item.slug) },
                        h('div', { style: styles.itemTitle }, item.title),
                      ),
                      h(
                        'div',
                        { style: styles.itemMeta },
                        h('span', { style: styles.slug }, item.slug),
                        h('span', { style: styles.dueText, title: item.outcome }, `${translate('archivedOn')} ${item.archived || '—'}`),
                      ),
                      open === item.slug
                        ? h(
                            'div',
                            { style: { display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }, 'data-lanes-archive-detail': item.slug },
                            h('div', { style: styles.materialNote }, `${translate('historyOutcome')}: ${item.outcome || '—'}`),
                            h('div', { style: styles.materialNote }, `${translate('historyEvidence')}: ${item.evidence || '—'}`),
                            h('div', { style: styles.materialNote }, `${translate('historySignoff')}: ${item.signoff || '—'}`),
                            item.leftover && item.leftover !== 'none' ? h('div', { style: styles.materialNote }, `${translate('historyLeftover')}: ${item.leftover}`) : null,
                            h(
                              'button',
                              {
                                type: 'button',
                                style: { ...styles.secondary, alignSelf: 'flex-start', marginTop: '4px' },
                                'data-lanes-archive-restore': item.slug,
                                disabled: busySlug === item.slug,
                                onClick: () => restore(item.slug),
                              },
                              busySlug === item.slug ? translate('loading') : translate('historyRestore'),
                            ),
                            failure ? h('div', { style: { color: TONE.error }, 'data-lanes-archive-restore-error': '' }, failure) : null,
                          )
                        : null,
                    ),
                  ),
                ),
        // Removed entries are not gone: `todo_remove` moves them to `trash/` with
        // the reason, so a mistaken removal is one click away from coming back.
        (state.trash ?? []).length === 0
          ? null
          : h(
              'div',
              { style: { padding: '8px 10px 0', display: 'flex', flexDirection: 'column', gap: '4px' }, 'data-lanes-trash': '' },
              h('div', { style: styles.sectionTitle }, `${translate('historyTrash')} · ${(state.trash ?? []).length}`),
              h(
                'ul',
                { style: styles.list, 'data-lanes-trash-list': '' },
                (state.trash ?? []).map((item) =>
                  h(
                    'li',
                    { key: `${item.slug}-${item.was}`, style: styles.item, 'data-lanes-trash-row': item.slug },
                    h('div', { style: styles.itemTitle }, item.title),
                    h(
                      'div',
                      { style: styles.itemMeta },
                      h('span', { style: styles.slug }, item.slug),
                      h('span', { style: styles.dueText }, `${translate('historyRemovedOn')} ${item.removed || '—'}`),
                    ),
                    h('div', { style: styles.materialNote }, `${translate('historyTrashReason')}: ${item.reason || '—'}`),
                    h(
                      'button',
                      {
                        type: 'button',
                        style: { ...styles.secondary, ...styles.btnSm, alignSelf: 'flex-start', marginTop: '4px' },
                        'data-lanes-trash-restore': item.slug,
                        disabled: busySlug === item.slug,
                        onClick: () => restore(item.slug),
                      },
                      busySlug === item.slug ? translate('loading') : translate('historyTrashRestore'),
                    ),
                  ),
                ),
              ),
            ),
      );
    }

    /** Short human size for a probe result (B / KB / MB / GB). */
    function formatBytes(size) {
      const n = Number(size);
      if (!Number.isFinite(n) || n < 0) return '—';
      if (n < 1024) return `${n} B`;
      const units = ['KB', 'MB', 'GB', 'TB'];
      let value = n / 1024;
      let at = 0;
      while (value >= 1024 && at < units.length - 1) {
        value /= 1024;
        at += 1;
      }
      return `${value >= 10 ? Math.round(value) : Math.round(value * 10) / 10} ${units[at]}`;
    }

    /**
     * Inline read-only preview of one path resource. The probe already told us
     * whether it is text or image, so an image renders straight from the
     * streaming route (never decoded as text) and text is fetched as JSON into
     * a bounded <pre>. A file that changed on disk shows its new content — this
     * is a live view of the pointer, never a stored copy.
     */
    function ResourcePreview({ slug, target, kind, absPath, onClose }) {
      const url = `/lanes/resource-preview?slug=${encodeURIComponent(slug)}&target=${encodeURIComponent(target)}`;
      const [state, setState] = React.useState(kind === 'image' ? { kind: 'image', url } : { kind: 'loading' });
      React.useEffect(() => {
        if (kind === 'image') {
          setState({ kind: 'image', url });
          return undefined;
        }
        let alive = true;
        setState({ kind: 'loading' });
        fetch(url, { headers: { accept: 'application/json' } })
          .then(async (response) => {
            const text = await response.text();
            let body;
            try {
              body = JSON.parse(text);
            } catch {
              body = { ok: false, kind: 'unreadable' };
            }
            if (!alive) return;
            if (body?.ok === true && body.kind === 'text') setState({ kind: 'text', text: body.text });
            else if (body?.ok === true && body.kind === 'image') setState({ kind: 'image', url });
            else setState({ kind: 'error', reason: body?.kind || 'unreadable' });
          })
          .catch((reason) => {
            if (alive) setState({ kind: 'error', reason: String(reason?.message || reason) });
          });
        return () => {
          alive = false;
        };
      }, [slug, target, kind, url]);
      return h(
        'div',
        { style: { marginTop: '6px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '6px', padding: '6px', background: 'var(--dsw-alias-bg-layer-1)' }, 'data-lanes-resource-preview-panel': '' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' } },
          h('span', { style: { flex: '1 1 auto', minWidth: 0, fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: absPath }, absPath),
          h('button', { type: 'button', style: styles.sourceButton, onClick: onClose }, translate('close')),
        ),
        state.kind === 'loading'
          ? h('div', { style: styles.settingsHint }, translate('loading'))
          : state.kind === 'image'
            ? h('img', { src: state.url, alt: target, onError: () => setState({ kind: 'error', reason: 'image' }), style: { maxWidth: '100%', maxHeight: '320px', display: 'block', borderRadius: '4px' } })
            : state.kind === 'text'
              ? h('pre', { style: styles.resourcePreviewText, 'data-lanes-resource-preview-text': '' }, state.text)
              : h('div', { style: styles.settingsHint }, `${translate('boardPreview')}: ${state.reason}`),
      );
    }

    /** A resource-manager-style glyph from the target's suffix / trailing slash. Paths only — no content is ever previewed. */
    function resourceIcon(item) {      const kind = String(item?.kind ?? '');
      if (kind === 'session') return '💬';
      if (kind === 'link') return '🔗';
      const raw = String(item?.target ?? '').trim();
      if (/[\\/]$/.test(raw)) return '📁'; // folder path (trailing slash / backslash)
      const target = raw.replace(/[\\/]+$/, '');
      const ext = (target.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();
      if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'heic'].includes(ext)) return '🖼️';
      if (['pdf', 'md', 'txt', 'doc', 'docx', 'rtf', 'odt'].includes(ext)) return '📄';
      if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return '🗜️';
      return '📎';
    }

    /** Resolve a file/folder resource to an absolute path for display and copy. Absolute targets pass through unchanged. */
    function resourceAbsPath(target, root) {
      const value = String(target ?? '').trim();
      if (/^([a-zA-Z]:[\\/]|[\\/])/.test(value)) return value; // already absolute
      if (!root) return value;
      return `${String(root).replace(/[\\/]+$/, '')}/${value.replace(/^[\\/]+/, '')}`;
    }

    function TaskBoardView({ slug, root, onClose, onEdit, onSaved, onOpenSource, onAccept, pending }) {
      const [loading, setLoading] = React.useState(true);
      const [error, setError] = React.useState(null);
      const [notice, setNotice] = React.useState(null);
      const [task, setTask] = React.useState(null);
      const [saving, setSaving] = React.useState(false);
      const [draft, setDraft] = React.useState({ kind: 'link', target: '', title: '' });
      const [confirmDrop, setConfirmDrop] = React.useState(false);
      const [dropReason, setDropReason] = React.useState('');
      // Accepting is a sign-off, so the board collects it as one: two fields the
      // owner fills in, both written into the archive record. A single click
      // that filled them in from the clock would be a signature nobody signed.
      const [confirmAccept, setConfirmAccept] = React.useState(false);
      const [acceptEvidence, setAcceptEvidence] = React.useState('');
      const [acceptSignoff, setAcceptSignoff] = React.useState('');
      // Probe results keyed by stored target: whether a path pointer still
      // exists, and its type/size. Missing keys are "not probed yet".
      const [probes, setProbes] = React.useState({});
      // The resource currently previewed inline (its target), or null.
      const [preview, setPreview] = React.useState(null);

      const load = React.useCallback(() => {
        if (typeof slug !== 'string' || !slug) return;
        fetch(`${TASK_ROUTE}?slug=${encodeURIComponent(slug)}`, { headers: { accept: 'application/json' } })
          .then((response) => response.json())
          .then((data) => {
            if (data?.ok !== true) throw new Error(data?.message || translate('editorLoadFailed'));
            setTask(data);
            setLoading(false);
          })
          .catch((reason) => {
            setError(String(reason?.message || reason));
            setLoading(false);
          });
      }, [slug]);

      React.useEffect(() => {
        setLoading(true);
        setError(null);
        setNotice(null);
        load();
      }, [load]);

      const save = async (patch) => {
        setSaving(true);
        setError(null);
        setNotice(null);
        try {
          const response = await fetch(TASK_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ slug, ...patch }),
          });
          const data = await response.json().catch(() => ({}));
          if (data?.ok !== true) throw new Error(data?.message || translate('editorSaveFailed'));
          if (data.task) setTask(data.task);
          setNotice(translate('editorSaved'));
          if (typeof onSaved === 'function') onSaved();
        } catch (reason) {
          setError(String(reason?.message || reason));
        } finally {
          setSaving(false);
        }
      };

      const meta = task?.meta ?? {};
      const sections = task?.sections ?? {};
      const milestones = Array.isArray(sections.milestones) ? sections.milestones : [];
      const resources = Array.isArray(sections.resources) ? sections.resources : [];
      // One "related conversations" list: the task's source session (creation
      // origin) plus every session resource, deduped by id. Both open the same
      // way, so they are one concept in the UI even though storage differs.
      const conversations = (() => {
        const byId = new Map();
        const put = (id, title, origin) => {
          const key = String(id ?? '').trim();
          if (!key) return;
          if (byId.has(key)) {
            // A session resource is removable even if the same id is also the
            // task's sourceSession; keep that flag when merging.
            if (origin === 'resource') byId.get(key).removable = true;
            return;
          }
          byId.set(key, { id: key, title: String(title ?? '').trim(), origin, removable: origin === 'resource' });
        };
        if (typeof meta.sourceSession === 'string' && meta.sourceSession.trim()) {
          put(meta.sourceSession, '', translate('boardSource'));
        }
        for (const r of resources) if (r?.kind === 'session') put(r.target, r.title, 'resource');
        return [...byId.values()];
      })();
      const dueDay = typeof meta.deadline === 'string' ? meta.deadline.slice(0, 10) : undefined;
      const dueTime = typeof meta.deadline === 'string' && meta.deadline.length > 10 ? meta.deadline.slice(11, 16) : undefined;
      const days = task?.derived?.daysLeft;

      // Probe every path resource once per task load. A path that no longer
      // exists is greyed out with a reason instead of looking like a live link;
      // the probe is a stat() only — no content is read.
      const fileTargets = resources.filter((r) => r?.kind === 'file').map((r) => r.target);
      const probeSignature = fileTargets.join('\u0000');
      React.useEffect(() => {
        if (typeof slug !== 'string' || !slug || fileTargets.length === 0) {
          setProbes({});
          return;
        }
        let alive = true;
        fetch('/lanes/resource-probe', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ slug }),
        })
          .then((r) => r.json())
          .then((data) => {
            if (!alive || data?.ok !== true) return;
            const next = {};
            for (const item of data.items ?? []) next[item.target] = item;
            setProbes(next);
          })
          .catch(() => {
            // A probe failure must never break the board; it stays "unknown".
          });
        return () => {
          alive = false;
        };
      }, [slug, probeSignature]);

      // Open a registered path resource in the OS default app. The host checks
      // the target is really one of this task's resources before spawning.
      const openInApp = async (target) => {
        try {
          const response = await fetch('/lanes/resource-open', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ slug, target }),
          });
          const body = await response.json().catch(() => ({}));
          if (body?.ok !== true) throw new Error(body?.message || translate('boardOpenFailed'));
        } catch (reason) {
          // Fall back to copying the path so the owner can open it by hand.
          setNotice(String(reason?.message || reason));
          copyPath(target);
        }
      };

      const toggleMilestone = (index) => {
        const next = milestones.map((m, at) => (at === index ? { ...m, done: m.done !== true } : m));
        save({ milestones: next });
      };
      const addResource = () => {
        const target = String(draft.target ?? '').trim();
        const kind = draft.kind;
        if (!target) return;
        // Inline validation before saving, so a bad entry never round-trips
        // through the server just to come back as an error.
        if (kind === 'link' && !/^https?:\/\//i.test(target)) {
          setNotice(translate('boardInvalidResource'));
          return;
        }
        const dupKey = (r) => `${r.kind}\u0000${r.kind === 'link' ? String(r.target).toLowerCase() : String(r.target).replace(/\\/g, '/')}`;
        if (resources.some((r) => dupKey(r) === dupKey({ kind, target }))) {
          setNotice(translate('boardDuplicateResource'));
          return;
        }
        setNotice(null);
        save({ resources: [...resources, { kind, target, title: String(draft.title ?? '').trim() || undefined }] });
        setDraft((rows) => ({ ...rows, target: '', title: '' }));
      };
      const removeResource = (index) => save({ resources: resources.filter((_, at) => at !== index) });
      const copyPath = async (target) => {
        const full = resourceAbsPath(target, root);
        try {
          await navigator.clipboard.writeText(full);
          setNotice(`${translate('boardCopied')}: ${full}`);
        } catch {
          setNotice(full);
        }
      };
      const copySlug = async () => {
        try {
          await navigator.clipboard.writeText(slug);
          setNotice(translate('boardCopied'));
        } catch {
          setNotice(slug);
        }
      };

      // Dropping is a soft archive, not a delete: the record moves to
      // archived/ and stays findable under History, so nothing is lost by a
      // mis-click. It still asks for one confirmation first.
      const drop = async () => {
        setSaving(true);
        setError(null);
        setNotice(null);
        try {
          const response = await fetch('/lanes/task-drop', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ slug, reason: dropReason.trim() || 'dropped from the ledger panel' }),
          });
          const data = await response.json().catch(() => ({}));
          if (data?.ok !== true) throw new Error(data?.message || translate('dropFailed'));
          if (typeof onSaved === 'function') onSaved();
          if (typeof onClose === 'function') onClose();
        } catch (reason) {
          setError(String(reason?.message || reason));
        } finally {
          setSaving(false);
        }
      };

      // Accepting is the owner's sign-off, so it belongs where the owner is
      // already reading the task — not only back in the list. The panel owns the
      // request; the board only reports the outcome and leaves on success.
      //
      // The two fields are not decoration: they are the delivery record. The
      // route refuses an accept that arrives without them, so opening this form
      // is the only way to close a task from the board.
      const accept = async () => {
        if (typeof onAccept !== 'function') return;
        const evidence = acceptEvidence.trim();
        const signoff = acceptSignoff.trim();
        if (!evidence || !signoff) {
          setError(translate('acceptNeedsBoth'));
          return;
        }
        setSaving(true);
        setError(null);
        setNotice(null);
        try {
          const ok = await onAccept(slug, { evidence, signoff });
          if (ok === false) {
            setError(translate('acceptFailed'));
            return;
          }
          if (typeof onClose === 'function') onClose();
        } finally {
          setSaving(false);
        }
      };

      const keyAt = (key) => {
        const [y, m, d] = String(key).split('-').map(Number);
        const at = new Date(y, m - 1, d);
        return Number.isNaN(at.getTime()) ? undefined : at.getTime();
      };
      const dates = milestones.map((m) => m.date).filter((key) => /^\d{4}-\d{2}-\d{2}$/.test(String(key)));
      if (dueDay) dates.push(dueDay);
      dates.sort();
      const t0 = dates.length ? keyAt(dates[0]) : undefined;
      const t1 = dates.length ? keyAt(dates[dates.length - 1]) : undefined;
      const pctOf = (key) => {
        const at = keyAt(key);
        if (!Number.isFinite(at) || !Number.isFinite(t0) || !Number.isFinite(t1)) return 50;
        if (t1 === t0) return 50;
        return Math.max(2, Math.min(98, ((at - t0) / (t1 - t0)) * 100));
      };
      const todayPct = (() => {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 === t0) return 50;
        return Math.max(0, Math.min(100, ((now.getTime() - t0) / (t1 - t0)) * 100));
      })();

      if (loading) return h('div', { style: styles.shell, 'data-lanes-panel': '' }, h('div', { style: styles.note }, translate('loading')));
      if (!task) {
        return h(
          'div',
          { style: styles.shell, 'data-lanes-panel': '', 'data-lanes-board': slug },
          h(ViewHeader, {
            title: translate('boardTitle'),
            onBack: onClose,
            backAttr: 'data-lanes-board-back',
          }),
          h('div', { style: styles.editorError }, error || translate('editorLoadFailed')),
        );
      }

      return h(
        'div',
        { style: styles.shell, 'data-lanes-panel': '', 'data-lanes-board': slug },
        h(ViewHeader, {
          title: meta.title || meta.description || slug,
          subtitle: translate(meta.status ?? 'todo'),
          onBack: onClose,
          backAttr: 'data-lanes-board-back',
          dataAttr: 'data-lanes-board-head',
          actions: h(
            'button',
            {
              type: 'button',
              style: { ...styles.secondary, ...styles.btnXs },
              'data-lanes-board-edit': '',
              onClick: () => { if (typeof onEdit === 'function') onEdit(slug); },
            },
            translate('boardEdit'),
          ),
        }),
        meta.description && meta.description.trim() !== String(meta.title ?? '').trim() ? h('p', { style: styles.boardDetail, 'data-lanes-board-detail': '' }, meta.description) : null,
        notice ? h('div', { style: styles.editorNotice, 'data-lanes-board-notice': '' }, notice) : null,
        error ? h('div', { style: styles.editorError, 'data-lanes-board-error': '' }, error) : null,
        h(
          'div',
          { style: styles.editorBody },
          h(
            'div',
            { style: styles.boardMeta },
            h('span', { style: styles.slug }, slug),
            meta.line ? h('span', null, `${meta.line} · ${translate('lane')}`) : null,
            dueDay ? h('span', null, `${translate('editorDeadline')} ${dueDay}${dueTime ? ` ${dueTime}` : ''}`) : null,
            typeof days === 'number' ? h('span', { style: { color: days < 0 ? 'var(--dsw-alias-state-error-primary)' : 'inherit' } }, days < 0 ? translate('boardOverdue').replace('{n}', String(-days)) : translate('boardDaysLeft').replace('{n}', String(days))) : null,
            task.derived?.priority ? h('span', null, task.derived.priority) : null,
            Array.isArray(meta.goals) && meta.goals.length ? h('span', null, `goals: ${meta.goals.join(', ')}`) : null,
            meta.judge ? h('span', null, `${translate('editorJudge')}: ${meta.judge}`) : null,
          ),
          h(
            'div',
            { style: styles.boardActions },
            // The same action set the list rows use — start / pause / finish /
            // accept — so the board and the queue can never offer different
            // moves for the same state. The picker stays for the moves this bar
            // does not name (blocked has no next step but "unblock" here).
            h(TaskActions, {
              slug,
              status: meta.status ?? 'todo',
              onMove: (_, id) => save({ status: MOVES[id]?.state ?? meta.status }),
              // The bar opens the sign-off form instead of closing the task: the
              // two lines the archive keeps have to be typed by the owner.
              onAccept: typeof onAccept === 'function' ? () => setConfirmAccept(true) : undefined,
              pending: pending === true,
              busy: saving === true || pending === true,
            }),
            h(
              'select',
              {
                style: { ...styles.input, width: 'auto', fontSize: '11.5px', padding: '4px 6px', lineHeight: '1.3' },
                value: meta.status ?? 'todo',
                disabled: saving === true,
                'data-lanes-board-status': '',
                onChange: (event) => save({ status: event.target.value }),
              },
              ORDER.map((state) => h('option', { key: state, value: state }, translate(state))),
            ),
            h('button', { type: 'button', style: { ...styles.secondary, ...styles.btnSm }, 'data-lanes-board-copy': '', onClick: copySlug }, translate('boardCopySlug')),
            h('button', { type: 'button', style: { ...styles.danger, ...styles.btnSm }, 'data-lanes-task-drop': '', disabled: saving === true, onClick: () => setConfirmDrop(true) }, translate('dropTask')),
          ),
          confirmDrop
            ? h(
                'div',
                { style: { ...styles.note, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }, 'data-lanes-drop-confirm': '' },
                h('span', null, translate('dropConfirm')),
                // The archive keeps this reason, and the agent reads it later as
                // history; a hardcoded string would read as a decision nobody made.
                h('input', {
                  style: { ...styles.input, flex: '1 1 160px', minWidth: 0 },
                  value: dropReason,
                  placeholder: translate('dropReasonPlaceholder'),
                  'data-lanes-drop-reason': '',
                  onChange: (event) => setDropReason(event.target.value),
                }),
                h('button', { type: 'button', style: { ...styles.danger, ...styles.btnSm, border: '1px solid var(--dsw-alias-state-error-primary)', borderRadius: '999px' }, 'data-lanes-drop-yes': '', disabled: saving === true, onClick: drop }, translate('dropConfirmBtn')),
                h('button', { type: 'button', style: { ...styles.secondary, ...styles.btnSm }, 'data-lanes-drop-no': '', onClick: () => { setConfirmDrop(false); setDropReason(''); } }, translate('dropCancel')),
              )
            : null,
          // Accepting is the closure gate, so the board asks for the two things
          // the archive record is made of. Without them the task stays where it
          // is: a signature the panel wrote itself is not a signature.
          confirmAccept
            ? h(
                'div',
                {
                  style: { ...styles.editorSection, borderColor: 'var(--dsw-alias-state-success-primary)' },
                  'data-lanes-accept-form': '',
                },
                h('div', { style: styles.editorSectionTitle }, h('span', null, translate('acceptTitle'))),
                h('div', { style: styles.settingsHint }, translate('acceptHint')),
                h('textarea', {
                  style: { ...styles.input, minHeight: '52px', resize: 'vertical', width: '100%', boxSizing: 'border-box' },
                  value: acceptEvidence,
                  placeholder: translate('acceptEvidencePlaceholder'),
                  'aria-label': translate('acceptEvidenceLabel'),
                  'data-lanes-accept-evidence': '',
                  onChange: (event) => setAcceptEvidence(event.target.value),
                }),
                h('textarea', {
                  style: { ...styles.input, minHeight: '40px', resize: 'vertical', width: '100%', boxSizing: 'border-box' },
                  value: acceptSignoff,
                  placeholder: translate('acceptSignoffPlaceholder'),
                  'aria-label': translate('acceptSignoffLabel'),
                  'data-lanes-accept-signoff': '',
                  onChange: (event) => setAcceptSignoff(event.target.value),
                }),
                h(
                  'div',
                  { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
                  h(
                    'button',
                    {
                      type: 'button',
                      style: { ...styles.actionBtn, ...styles.actionBtnAccept, ...(saving === true ? styles.actionBtnDisabled : null) },
                      'data-lanes-accept-yes': '',
                      disabled: saving === true,
                      onClick: accept,
                    },
                    translate('acceptConfirm'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      style: { ...styles.secondary, ...styles.btnSm },
                      'data-lanes-accept-no': '',
                      onClick: () => { setConfirmAccept(false); setAcceptEvidence(''); setAcceptSignoff(''); },
                    },
                    translate('acceptCancel'),
                  ),
                ),
              )
            : null,
          // The review request is what makes an accept an informed decision, so it
          // sits above the actions rather than inside the progress log.
          meta.status === 'review' || sections.review
            ? h(
                'div',
                { style: { ...styles.editorSection, borderColor: meta.status === 'review' ? 'var(--dsw-alias-state-warn-primary)' : undefined }, 'data-lanes-board-review': '' },
                h('div', { style: styles.editorSectionTitle }, h('span', null, translate('boardReview'))),
                sections.review
                  ? h('div', { style: { fontSize: '11.5px', lineHeight: 1.5, whiteSpace: 'pre-wrap' }, 'data-lanes-board-review-text': '' }, sections.review)
                  : h('div', { style: { ...styles.settingsHint, color: 'var(--dsw-alias-state-warn-primary)' } }, translate('boardReviewMissing')),
              )
            : null,
          h(
            'div',
            { style: styles.editorSection, 'data-lanes-board-timeline': '' },
            h('div', { style: styles.editorSectionTitle }, h('span', null, translate('boardTimeline')), h('span', { style: { fontSize: '9px', color: 'var(--dsw-alias-label-tertiary)' } }, `${milestones.filter((m) => m.done).length}/${milestones.length}`)),
            dates.length === 0
              ? h('div', { style: styles.settingsHint }, translate('boardNoMilestones'))
              : h(
                  'div',
                  { style: styles.boardMiniTrack },
                  h('div', { style: { position: 'absolute', left: `${pctOf(dates[0])}%`, right: `${100 - pctOf(dates[dates.length - 1])}%`, top: '11px', height: '2px', background: 'var(--dsw-alias-border-l2)' } }),
                  h('div', { style: { position: 'absolute', top: 0, bottom: 0, left: `${todayPct}%`, borderLeft: '1px dashed var(--dsw-alias-state-business-primary)', opacity: 0.5 } }),
                  milestones.map((m, index) =>
                    /^\d{4}-\d{2}-\d{2}$/.test(String(m.date))
                      ? h('span', {
                          key: `bm-${index}`,
                          style: { position: 'absolute', top: '7px', left: `${pctOf(m.date)}%`, width: '10px', height: '10px', marginLeft: '-5px', borderRadius: '50%', boxSizing: 'border-box', border: '1px solid var(--dsw-alias-state-business-primary)', background: m.done ? 'var(--dsw-alias-state-done-primary)' : 'var(--dsw-alias-bg-layer-1)', zIndex: 2 },
                          title: `${m.date} ${m.title}`,
                        })
                      : null,
                  ),
                  dueDay ? h('span', { style: { position: 'absolute', top: '3px', left: `${pctOf(dueDay)}%`, width: '2px', height: '18px', marginLeft: '-1px', background: 'var(--dsw-alias-state-error-primary)' }, title: `${translate('editorDeadline')} ${dueDay}` }) : null,
                ),
          ),
          h(
            'div',
            { style: styles.editorSection },
            h('div', { style: styles.editorSectionTitle }, h('span', null, translate('editorMilestones'))),
            milestones.length === 0
              ? h('div', { style: styles.settingsHint }, translate('boardNoMilestones'))
              : milestones.map((m, index) =>
                  h(
                    'label',
                    { key: `bms-${index}`, style: styles.editorRow },
                    h('input', { type: 'checkbox', style: styles.editorCheck, checked: m.done === true, disabled: saving === true, onChange: () => toggleMilestone(index), 'data-lanes-board-milestone': index }),
                    h('span', { style: styles.editorDate, fontSize: '11px', padding: '2px 4px' }, m.date),
                    h('span', { style: { flex: '1 1 auto', minWidth: 0, fontSize: '11px' } }, m.title),
                  ),
                ),
          ),
          h(
            'div',
            { style: styles.editorSection, 'data-lanes-board-resources': '' },
            h('div', { style: styles.editorSectionTitle }, h('span', null, translate('boardResources')), h('span', { style: { fontSize: '9px', color: 'var(--dsw-alias-label-tertiary)' } }, String(resources.length))),
            // Group 1 — related conversations (source session + session resources, merged).
            conversations.length
              ? h('div', { style: { marginBottom: '6px' } },
                  h('div', { style: { fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)', marginBottom: '2px' } }, translate('boardRelatedSessions')),
                  conversations.map((c) =>
                    h('div', { key: `conv-${c.id}`, style: styles.boardResRow },
                      h('span', { style: styles.boardResKind }, '💬'),
                      h('span', { style: { ...styles.boardResTarget, color: 'inherit' }, title: c.id }, c.title || c.id),
                      typeof onOpenSource === 'function'
                        ? h('button', { type: 'button', style: styles.sourceButton, 'data-lanes-resource-open': c.id, onClick: () => onOpenSource(c.id) }, translate('source'))
                        : null,
                      c.removable
                        ? h('button', {
                            type: 'button',
                            style: styles.danger,
                            title: translate('editorRemove'),
                            disabled: saving === true,
                            'data-lanes-resource-remove-session': c.id,
                            onClick: () => removeResource(resources.findIndex((r) => r?.kind === 'session' && r.target === c.id)),
                          }, '×')
                        : null,
                    ),
                  ),
                )
              : null,
            // Group 2 — path references & links. Icons inferred from the target.
            resources.filter((r) => r?.kind !== 'session').length === 0 && conversations.length === 0
              ? h('div', { style: styles.settingsHint }, translate('boardNoResources'))
              : resources.filter((r) => r?.kind !== 'session').map((item) => {
                  const probe = item.kind === 'file' ? probes[item.target] : undefined;
                  const missing = probe && probe.exists === false;
                  const denied = probe?.reason === 'denied';
                  const probeNote = !probe ? '' : missing ? translate(denied ? 'boardProbeDenied' : 'boardProbeMissing') : probe.kind === 'dir' ? translate('boardProbeDir') : `${translate('boardProbeSize')} ${formatBytes(probe.size)}`;
                  const canPreview = Boolean(probe?.exists) && (probe.preview === 'text' || probe.preview === 'image');
                  return h(
                    'div',
                    { key: `br-${item.kind}-${item.target}`, style: { ...styles.boardResRow, opacity: missing ? 0.5 : 1 }, 'data-lanes-resource-row': '', 'data-lanes-resource-missing': missing ? '1' : undefined },
                    h('span', { style: styles.boardResKind, title: translate(`boardKind${item.kind === 'link' ? 'Link' : 'File'}`) }, resourceIcon(item)),
                    item.kind === 'link'
                      ? h('a', { href: item.target, target: '_blank', rel: 'noreferrer', style: styles.boardResTarget, title: item.target }, item.title || item.target)
                      : h('span', { style: { ...styles.boardResTarget, color: 'inherit', textDecoration: missing ? 'line-through' : 'none' }, title: resourceAbsPath(item.target, root) }, item.title && item.title !== item.target ? `${item.title} · ${item.target}` : item.target),
                    probeNote ? h('span', { style: { fontSize: '9.5px', color: 'var(--dsw-alias-label-tertiary)', flexShrink: 0 }, 'data-lanes-resource-probe': missing ? 'missing' : 'ok' }, probeNote) : null,
                    item.kind !== 'link' && probe?.exists
                      ? h('button', { type: 'button', style: styles.sourceButton, title: translate('boardOpen'), 'data-lanes-resource-open-app': item.target, onClick: () => openInApp(item.target) }, translate('boardOpen'))
                      : null,
                    canPreview
                      ? h('button', { type: 'button', style: styles.sourceButton, title: translate('boardPreview'), 'data-lanes-resource-preview': item.target, onClick: () => setPreview(preview === item.target ? null : item.target) }, preview === item.target ? translate('close') : translate('boardPreview'))
                      : null,
                    item.kind !== 'link'
                      ? h('button', { type: 'button', style: styles.sourceButton, title: resourceAbsPath(item.target, root), 'data-lanes-resource-copy': item.target, onClick: () => copyPath(item.target) }, translate('boardCopyPath'))
                      : null,
                    h('button', { type: 'button', style: styles.danger, title: translate('editorRemove'), disabled: saving === true, 'data-lanes-resource-remove': item.target, onClick: () => removeResource(resources.indexOf(item)) }, '×'),
                  );
                }),
            h(
              'div',
              { style: { ...styles.editorRow, marginTop: '4px' } },
              h(
                'select',
                { style: { ...styles.input, width: '72px', fontSize: '11px', padding: '3px 4px', flexShrink: 0 }, value: draft.kind, 'data-lanes-resource-kind': '', onChange: (event) => setDraft((rows) => ({ ...rows, kind: event.target.value })) },
                h('option', { value: 'link' }, translate('boardKindLink')),
                h('option', { value: 'file' }, translate('boardKindFile')),
                h('option', { value: 'session' }, translate('boardKindSession')),
              ),
              h('input', { style: { ...styles.input, flex: '1 1 auto', minWidth: 0, fontSize: '11px' }, placeholder: translate('boardResourceTarget'), value: draft.target, 'data-lanes-resource-target': '', onChange: (event) => setDraft((rows) => ({ ...rows, target: event.target.value })) }),
              h('input', { style: { ...styles.input, width: '96px', fontSize: '11px', flexShrink: 0 }, placeholder: translate('boardResourceTitle'), value: draft.title, 'data-lanes-resource-title': '', onChange: (event) => setDraft((rows) => ({ ...rows, title: event.target.value })) }),
              h('button', { type: 'button', style: { ...styles.secondary, ...styles.btnSm }, disabled: saving === true, 'data-lanes-resource-add': '', onClick: addResource }, '+'),
            ),
            // Inline preview of the resource chosen with the "preview" button.
            // Images render from the streaming route; text is fetched as JSON.
            // Nothing here is copied into the ledger — it is a live view of the
            // path, so a changed file shows its new content on the next open.
            preview
              ? h(ResourcePreview, { slug, target: preview, kind: probes[preview]?.preview, absPath: resourceAbsPath(preview, root), onClose: () => setPreview(null) })
              : null,
          ),
          h(
            'div',
            { style: styles.editorSection },
            h('div', { style: styles.editorSectionTitle }, h('span', null, translate('boardProgress'))),
            h('pre', { style: styles.editorProgress, 'data-lanes-board-progress': '' }, sections.progress || '—'),
          ),
        ),
      );
    }

// Timeline: one lane per task, time running left → right. The view is a
    // windowed departure board: a pinned name rail, a month/day ruler, a
    // lane-coloured bar per task, milestone diamonds on the bar and the
    // deadline as a flag. "Merged" folds every lane into one chronological
    // column so a narrow panel can still read the plan as a feed.

    function TimelineView({ tasks, timetable, onOpenTask }) {
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const tracks = timelineTracksOf(tasks, timetable);
      const [size, setSize] = React.useState(() => timelineSizeFor(tracks, todayKey));
      const [anchor, setAnchor] = React.useState(todayKey);
      const [expanded, setExpanded] = React.useState(null);
      // The agenda is the default: most ledgers are a list of dated moments, not
      // a set of overlapping projects, and a date spine reads that in a narrow
      // panel where a gantt mostly draws empty canvas. The board is still one
      // click away for anyone who wants to compare spans.
      const [mode, setMode] = React.useState('agenda');
      const [measured, setMeasured] = React.useState(0);
      const [zoomView, setZoomView] = React.useState(null);
      const [brush, setBrush] = React.useState(null);
      const viewportRef = React.useRef(null);
      const zoomRef = React.useRef(null);
      React.useEffect(() => {
        const node = viewportRef.current;
        if (!node) return undefined;
        const read = () => setMeasured((value) => {
          const next = node.clientWidth || 0;
          return next === value ? value : next;
        });
        read();
        if (typeof ResizeObserver !== 'function') return undefined;
        const observer = new ResizeObserver(read);
        observer.observe(node);
        return () => { try { observer.disconnect(); } catch {} };
      }, []);
      React.useEffect(() => {
        const node = viewportRef.current;
        if (!node || typeof node.addEventListener !== 'function') return undefined;
        const handleWheel = (event) => {
          if (!(event.ctrlKey || event.metaKey)) return;
          event.preventDefault();
          if (zoomRef.current) zoomRef.current(event.deltaY < 0 ? 1.5 : 0.7);
        };
        node.addEventListener('wheel', handleWheel, { passive: false });
        return () => node.removeEventListener('wheel', handleWheel);
      }, []);

      const monthNames = (translate('monthNames') || '').split(',');
      const weekdays = (translate('weekday') || '').split(',');
      const zh = String(translate('dateLocale') || '').startsWith('zh');
      const measuredWidth = measured > 0 ? measured : 372;
      // Give task names room on a wide board without starving a narrow canvas.
      const railW = measuredWidth >= 760 ? 196 : measuredWidth >= 520 ? 168 : 142;
      const baseWin = timelineWindow(size, anchor, tracks);
      const zoomedWin = zoomView ? timelineRange(zoomView.start, zoomView.end) : null;
      const win = zoomedWin || baseWin;
      // The board fills the viewport, so the fixed windows never need a
      // horizontal scroll; "all" gives up and scrolls only when a plan is so
      // long that a day would be less than half a pixel.
      const canvasW = Math.max(120, Math.round(Math.max(measuredWidth - railW - 14, 120)));
      const px = Math.max(0.4, canvasW / Math.max(1, win.days));
      const at = (key) => timelineDays(win.start, key);
      const xOf = (key) => at(key) * px;
      const clampX = (value) => Math.max(0, Math.min(canvasW, value));
      const dayText = (key) => {
        const date = timelineDay(key);
        if (!date) return key;
        return zh ? `${date.getMonth() + 1}.${date.getDate()}` : `${date.getMonth() + 1}/${date.getDate()}`;
      };
      const bySlug = new Map((Array.isArray(tasks) ? tasks : []).map((task) => [task.slug, task]));
      const taskOf = (track) => bySlug.get(track.slug) || { slug: track.slug };
      const nameOf = (task) => `${task?.title ?? ''}`.trim() || `${task?.description ?? ''}`.trim() || task?.slug || 'task';
      const laneOf = (task) => {
        const raw = String(task?.line || '');
        const key = LANE_TONE[raw] ? raw : LETTER_TO_LANE[raw.toUpperCase()];
        return LANE_TONE[key] || 'var(--dsw-alias-state-business-primary)';
      };
      const kindLabel = (kind) => {
        const key = kind === 'deadline' ? 'timelineDeadline'
          : kind === 'milestone' ? 'timelineMilestoneLegend'
            : kind === 'course' ? 'kindCourse'
              : kind === 'exam' ? 'kindExam'
                : kind === 'meeting' ? 'kindMeeting'
                  : kind === 'event' ? 'kindEvent'
                    : 'kindBlock';
        return translate(key);
      };
      const progressOf = (track) => {
        const milestones = track.points.filter((point) => point.kind === 'milestone');
        if (!milestones.length) return null;
        const done = milestones.filter((point) => point.done).length;
        return { done, total: milestones.length, ratio: done / milestones.length };
      };
      const barOf = (track) => {
        const left = clampX(xOf(track.start));
        const right = clampX(xOf(track.end) + px);
        return {
          left,
          width: Math.max(10, right - left),
          clippedLeft: String(track.start) < win.start,
          clippedRight: String(track.end) > win.end,
        };
      };

      if (!tracks.length) {
        return h('div', { style: styles.tvEmpty, 'data-lanes-timeline-empty': '' },
          h('span', null, translate('timelineEmpty')),
          h('span', { style: styles.tvEmptyHint }, translate('timelineEmptyHint')),
        );
      }

      const visible = tracks.filter((track) => String(track.end) >= win.start && String(track.start) <= win.end);
      const arranged = timelineArrange(visible);
      // Merged feed groups by (date, task), not by raw node. One dated event is
      // routinely recorded in several places on a task — its deadline, its
      // `## 时间` block and a `## 里程碑` entry can all land on the same day — so
      // a node-per-row feed shows one event as two or three "duplicate" rows.
      // Grouping keeps every fact (each kind becomes a chip) while the feed
      // reads as one line per task per day.
      const mergedPoints = [];
      const mergedByDay = new Map();
      for (const track of visible) {
        for (const point of track.points) {
          if (String(point.date) < win.start || String(point.date) > win.end) continue;
          const key = `${point.date}|${track.slug}`;
          let group = mergedByDay.get(key);
          if (!group) {
            group = { date: point.date, slug: track.slug, points: [] };
            mergedByDay.set(key, group);
            mergedPoints.push(group);
          }
          group.points.push(point);
        }
      }
      mergedPoints.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.slug).localeCompare(String(b.slug)));

      // Month bands, so the ruler says where you are without reading dates.
      const months = [];
      const firstAt = timelineDay(win.start);
      const lastAt = timelineDay(win.end);
      if (firstAt && lastAt) {
        let cursor = new Date(firstAt.getFullYear(), firstAt.getMonth(), 1);
        while (cursor <= lastAt) {
          const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
          const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
          const segStart = monthStart < firstAt ? firstAt : monthStart;
          const segEnd = monthEnd > lastAt ? lastAt : monthEnd;
          const segDays = timelineDays(timelineKey(segStart), timelineKey(segEnd)) + 1;
          months.push({
            key: `${segStart.getFullYear()}-${segStart.getMonth()}`,
            left: xOf(timelineKey(segStart)),
            width: segDays * px,
            label: monthNames[segStart.getMonth()] ?? String(segStart.getMonth() + 1),
            year: segStart.getFullYear(),
            num: segStart.getMonth() + 1,
          });
          cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
        }
      }

      // Ticks adapt to the scale: two weeks get weekday + day, a month gets
      // every second day, a quarter gets Mondays, and a multi-year "all" gets
      // the month names it already carries in the band above.
      const ticks = [];
      if (px >= 18) {
        for (let offset = 0; offset < win.days; offset += 1) {
          const key = timelineShift(win.start, offset);
          const date = timelineDay(key);
          if (!date) continue;
          ticks.push({
            key,
            left: offset * px + px / 2,
            label: String(date.getDate()),
            weekday: weekdays[(date.getDay() + 6) % 7] ?? '',
            major: date.getDay() === 1,
          });
        }
      } else if (px >= 7) {
        for (let offset = 0; offset < win.days; offset += 2) {
          const key = timelineShift(win.start, offset);
          const date = timelineDay(key);
          if (!date) continue;
          ticks.push({ key, left: offset * px + px / 2, label: String(date.getDate()), weekday: '', major: date.getDay() === 1 });
        }
      } else if (px >= 2.6) {
        const weekStep = px >= 4 ? 7 : 14;
        let cursor = timelineDay(win.start);
        if (cursor && cursor.getDay() !== 1) cursor.setDate(cursor.getDate() + ((8 - cursor.getDay()) % 7));
        while (cursor && timelineKey(cursor) <= win.end) {
          const key = timelineKey(cursor);
          ticks.push({ key, left: xOf(key) + px / 2, label: `${cursor.getMonth() + 1}.${cursor.getDate()}`, weekday: '', major: true });
          cursor.setDate(cursor.getDate() + weekStep);
        }
      } else {
        for (const month of months) ticks.push({ key: `m${month.key}`, left: month.left + 2, label: month.label, weekday: '', major: true, alignStart: true });
      }

      const dayLines = [];
      const weekLines = [];
      const monthLines = [];
      if (px >= 5) {
        for (let offset = 1; offset < win.days; offset += 1) {
          const date = timelineDay(timelineShift(win.start, offset));
          if (!date) continue;
          dayLines.push({ key: offset, left: offset * px });
          if (date.getDay() === 1) weekLines.push({ key: offset, left: offset * px });
          if (date.getDate() === 1) monthLines.push({ key: offset, left: offset * px });
        }
      } else if (px >= 2.4) {
        for (let offset = 1; offset < win.days; offset += 1) {
          const date = timelineDay(timelineShift(win.start, offset));
          if (!date) continue;
          if (date.getDay() === 1) weekLines.push({ key: offset, left: offset * px });
          if (date.getDate() === 1) monthLines.push({ key: offset, left: offset * px });
        }
      } else {
        for (const month of months) if (month.left > 0) monthLines.push({ key: `m${month.key}`, left: month.left });
      }
      const weekends = [];
      if (px >= 4) {
        for (let offset = 0; offset < win.days; offset += 1) {
          const date = timelineDay(timelineShift(win.start, offset));
          if (date && (date.getDay() === 0 || date.getDay() === 6)) weekends.push({ key: offset, left: offset * px, width: px });
        }
      }
      const todayX = todayKey >= win.start && todayKey <= win.end ? xOf(todayKey) + px / 2 : null;

      const zoomBy = (factor) => {
        const nextDays = Math.max(2, Math.min(baseWin.days, Math.round(win.days / factor)));
        if (nextDays >= baseWin.days) {
          setZoomView(null);
          return;
        }
        const focus = todayKey >= win.start && todayKey <= win.end
          ? todayKey
          : timelineShift(win.start, Math.floor((win.days - 1) / 2));
        const focusIndex = Math.max(0, Math.min(win.days - 1, timelineDays(win.start, focus)));
        const ratio = win.days > 1 ? focusIndex / (win.days - 1) : 0.5;
        const maxOffset = Math.max(0, baseWin.days - nextDays);
        const offset = Math.max(0, Math.min(maxOffset, Math.round(focusIndex - ratio * (nextDays - 1))));
        const start = timelineShift(baseWin.start, offset);
        setZoomView({ start, end: timelineShift(start, nextDays - 1) });
      };
      zoomRef.current = zoomBy;
      const navDisabled = size === 'all' && !zoomedWin;
      const step = (direction) => {
        if (navDisabled) return;
        setExpanded(null);
        if (zoomedWin) {
          const span = Math.max(1, zoomedWin.days);
          const shift = Math.max(1, Math.round(span * 0.65)) * direction;
          let start = timelineShift(zoomedWin.start, shift);
          let end = timelineShift(zoomedWin.end, shift);
          if (String(start) < String(baseWin.start)) {
            start = baseWin.start;
            end = timelineShift(start, span - 1);
          }
          if (String(end) > String(baseWin.end)) {
            end = baseWin.end;
            start = timelineShift(end, -(span - 1));
          }
          setZoomView({ start, end });
          return;
        }
        setAnchor((value) => timelineStepWindow(size, value, direction));
      };
      const goToday = () => {
        setAnchor(todayKey);
        setZoomView(null);
        if (size === 'all') setSize('30d');
        setExpanded(null);
      };
      const brushX = (event) => {
        const rect = event?.currentTarget?.getBoundingClientRect ? event.currentTarget.getBoundingClientRect() : { left: 0, width: canvasW };
        const raw = Number(event?.clientX) - Number(rect.left || 0);
        return Math.max(0, Math.min(canvasW, Number.isFinite(raw) ? raw : 0));
      };
      const startBrush = (event) => {
        if (event?.button !== undefined && event.button !== 0) return;
        const x = brushX(event);
        setBrush({ start: x, current: x });
        if (event?.currentTarget?.setPointerCapture && event.pointerId !== undefined) {
          try { event.currentTarget.setPointerCapture(event.pointerId); } catch {}
        }
      };
      const moveBrush = (event) => {
        if (!brush) return;
        const x = brushX(event);
        setBrush((value) => (value ? { ...value, current: x } : value));
      };
      const endBrush = (event) => {
        if (!brush) return;
        const x = brushX(event);
        const left = Math.min(brush.start, x);
        const right = Math.max(brush.start, x);
        setBrush(null);
        if (right - left < 6) return;
        const dayAt = (position) => timelineShift(win.start, Math.min(win.days - 1, Math.max(0, Math.floor(position / px))));
        let start = dayAt(left);
        let end = dayAt(right);
        if (String(start) === String(end)) end = timelineShift(end, 1);
        setZoomView({ start, end });
        setExpanded(null);
      };
      const windowItems = [
        { id: '2w', label: translate('timelineWindow2w') },
        { id: '30d', label: translate('timelineWindow30d') },
        { id: '3m', label: translate('timelineWindow3m') },
        { id: 'all', label: translate('timelineWindowAll') },
      ];
      const modeItems = [
        { id: 'agenda', label: translate('timelineModeAgenda') },
        { id: 'tracks', label: translate('timelineModeTracks') },
      ];
      const pickWindow = (id) => {
        setSize(id);
        setZoomView(null);
        setBrush(null);
        setExpanded(null);
      };
      const pickMode = (id) => setMode(id === 'tracks' ? 'tracks' : 'agenda');
      // Zoom is three actions (out / fit / in), not a choice with a selected
      // member, so it is not a `Segmented`. It still paints on the same rail and
      // uses the same button style, which is what makes the toolbar read as one
      // row instead of three widgets from three eras.
      const zoomButton = (id, label, title, disabled, onClick) => h('button', {
        key: id,
        type: 'button',
        title,
        'aria-label': title,
        'data-lanes-timeline-zoom': id,
        disabled,
        style: { ...styles.segBtn, ...styles.segBtnIcon, ...(disabled ? styles.tvZoomDisabled : null) },
        onClick,
      }, label);
      const toolbar = h('div', { style: styles.tvToolbar, 'data-lanes-timeline-toolbar': '' },
        h('div', { style: styles.tvNav },
          h('button', {
            type: 'button',
            title: translate('timelinePrev'),
            'aria-label': translate('timelinePrev'),
            'data-lanes-timeline-prev': '',
            style: { ...styles.tvNavBtn, ...(navDisabled ? styles.tvNavBtnDisabled : null) },
            disabled: navDisabled,
            onClick: () => step(-1),
          }, '‹'),
          h('button', {
            type: 'button',
            'data-lanes-timeline-today-btn': '',
            style: styles.tvTodayBtn,
            onClick: goToday,
          }, translate('timelineToday')),
          h('button', {
            type: 'button',
            title: translate('timelineNext'),
            'aria-label': translate('timelineNext'),
            'data-lanes-timeline-next': '',
            style: { ...styles.tvNavBtn, ...(navDisabled ? styles.tvNavBtnDisabled : null) },
            disabled: navDisabled,
            onClick: () => step(1),
          }, '›'),
        ),
        h('span', { style: styles.tvRange, 'data-lanes-timeline-range': '' }, `${dayText(win.start)} – ${dayText(win.end)}`),
        h('div', { style: styles.tvTools },
          h(Segmented, {
            items: windowItems,
            value: zoomedWin ? null : size,
            onPick: pickWindow,
            dataAttr: 'data-lanes-timeline-window',
            label: translate('calTimeline'),
            size: 'sm',
          }),
          h(Segmented, {
            items: modeItems,
            value: mode,
            onPick: pickMode,
            dataAttr: 'data-lanes-timeline-mode',
            label: translate('timelineModeTracks'),
            size: 'sm',
          }),
          h('div', { style: styles.seg, role: 'group', 'aria-label': translate('timelineZoomIn') },
            zoomButton('out', '−', translate('timelineZoomOut'), !zoomedWin, () => zoomBy(0.7)),
            zoomButton('fit', translate('timelineFit'), translate('timelineFit'), !zoomedWin, () => { setZoomView(null); setBrush(null); }),
            zoomButton('in', '+', translate('timelineZoomIn'), false, () => zoomBy(1.5)),
          ),
        ),
      );

      const emptyWindow = h('div', { style: styles.tvEmpty, 'data-lanes-timeline-window-empty': '' },
        h('span', null, translate('timelineWindowEmpty')),
        h('span', { style: styles.tvEmptyHint }, translate('timelineWindowEmptyHint')),
        h('button', { type: 'button', style: styles.tvEmptyAction, onClick: () => setSize('all') }, translate('timelineWindowAll')),
      );

      if (mode === 'agenda') {
        // Two shapes, two treatments. A track with a milestone or a deadline is
        // something that happens on a day, so it belongs on the date spine. A
        // track that only carries timetable blocks is a range with no moment
        // (a course running all term), so it is compressed into the band at the
        // bottom instead of taking a full row to say "still going".
        const eventRows = mergedPoints.filter((group) => {
          const track = visible.find((item) => item.slug === group.slug);
          return track && !timelineIsSpan(track);
        });
        const spans = visible.filter(timelineIsSpan)
          .slice()
          .sort((a, b) => String(a.end).localeCompare(String(b.end)) || String(a.slug).localeCompare(String(b.slug)));

        const dayOffset = (key) => timelineDays(todayKey, key);
        const relative = (key) => {
          const gap = dayOffset(key);
          if (gap === 0) return translate('timelineDueToday');
          if (gap > 0) return translate('timelineDaysAhead').replace('{n}', String(gap));
          return translate('timelineOverdue').replace('{n}', String(-gap));
        };

        const rows = [];
        const byWeek = new Map();
        for (const group of eventRows) {
          const week = timelineWeekStart(group.date);
          if (!week) continue;
          if (!byWeek.has(week)) byWeek.set(week, []);
          byWeek.get(week).push(group);
        }

        // Walk every week the window covers, not only the ones with events, so
        // an empty stretch is stated once instead of silently skipped.
        const weeks = [];
        if (win.start && win.end) {
          let cursor = timelineWeekStart(win.start);
          let guard = 0;
          while (cursor && String(cursor) <= String(win.end) && guard < 400) {
            guard += 1;
            weeks.push(cursor);
            cursor = timelineShift(cursor, 7);
          }
        }
        let gapRun = 0;
        const flushGap = (key) => {
          if (!gapRun) return;
          rows.push(h('div', { key: `gap${key}`, style: styles.tvAgGap, 'data-lanes-timeline-gap': String(gapRun) },
            gapRun === 1
              ? translate('timelineWeekGap')
              : translate('timelineWeekGapMany').replace('{n}', String(gapRun))));
          gapRun = 0;
        };

        for (const week of weeks) {
          const items = byWeek.get(week) || [];
          if (!items.length) {
            gapRun += 1;
            continue;
          }
          flushGap(week);
          const weekEnd = timelineShift(week, 6);
          const holdsToday = String(todayKey) >= String(week) && String(todayKey) <= String(weekEnd);
          rows.push(h('div', { key: `w${week}`, style: { ...styles.tvAgWeek, ...(holdsToday ? styles.tvAgWeekNow : null) } },
            h('span', null, `${dayText(week)} – ${dayText(weekEnd)}`),
            h('span', { style: styles.tvAgWeekRule }),
          ));
          for (const group of items) {
            const date = timelineDay(group.date);
            if (!date) continue;
            const task = bySlug.get(group.slug) || { slug: group.slug };
            const parentTask = task.parent ? bySlug.get(task.parent) : null;
            const tone = laneOf(task);
            const kinds = [];
            for (const point of group.points) if (!kinds.includes(point.kind)) kinds.push(point.kind);
            const markKind = kinds.includes('milestone') ? 'milestone' : kinds.includes('deadline') ? 'deadline' : 'entry';
            const milestoneDone = group.points.some((point) => point.kind === 'milestone' && point.done);
            const isDeadline = kinds.includes('deadline');
            const rawLabels = [];
            for (const point of group.points) {
              const label = String(point.label || '').trim();
              if (!label || label === nameOf(task) || rawLabels.includes(label)) continue;
              rawLabels.push(label);
            }
            const kept = [];
            for (const label of [...rawLabels].sort((a, b) => b.length - a.length)) {
              if (!kept.some((other) => other.includes(label))) kept.push(label);
            }
            const labels = rawLabels.filter((label) => kept.includes(label));
            const past = String(group.date) < String(todayKey);
            const isToday = group.date === todayKey;
            rows.push(h('button', {
              key: `${group.slug}:${group.date}`,
              type: 'button',
              style: { ...styles.tvAgRow, ...(isToday ? styles.tvAgRowToday : null), ...(past ? styles.tvAgRowPast : null) },
              'data-lanes-timeline-point': `${group.slug}:${group.date}`,
              'data-lanes-timeline-count': String(group.points.length),
              title: `${group.date} ${nameOf(task)}${parentTask ? ` (${translate('timelineUnder')} ${nameOf(parentTask)})` : ''} ${labels.join(' ')}`.trim(),
              onClick: () => { if (typeof onOpenTask === 'function') onOpenTask(group.slug); },
            },
              h('span', { style: styles.tvAgDate },
                h('span', { style: { ...styles.tvAgDay, ...(isToday ? styles.tvAgDayToday : null) } }, String(date.getDate())),
                h('span', { style: styles.tvAgWeekday }, weekdays[(date.getDay() + 6) % 7] ?? ''),
              ),
              h('span', { style: styles.tvAgBody },
                h('span', { style: styles.tvAgTitle },
                  h('span', {
                    style: { ...styles.tvAgDot, background: markKind === 'deadline' ? 'var(--dsw-alias-state-error-primary)' : tone, ...(markKind === 'milestone' && !milestoneDone ? { background: 'transparent', border: `1.5px solid ${tone}`, boxSizing: 'border-box' } : null) },
                    'data-lanes-timeline-mark': markKind,
                  }),
                  h('span', { style: { ...styles.tvAgTitleText, ...(past ? styles.tvAgTitleDone : null) } }, `${parentTask ? '↳ ' : ''}${nameOf(task)}`),
                  h('span', { style: styles.tvAgRight }, relative(group.date)),
                ),
                h('span', { style: styles.tvAgMeta },
                  kinds.map((kind) => h('span', { key: kind, style: { ...styles.tvAgChip, ...(kind === 'deadline' ? styles.tvAgChipDue : null) } }, kindLabel(kind))),
                  labels.map((label, index) => h('span', { key: `l${index}`, style: styles.tvAgLabel }, label)),
                  parentTask ? h('span', { style: styles.tvAgLabel }, `${translate('timelineUnder')} ${nameOf(parentTask)}`) : null,
                  isDeadline && past ? null : null,
                ),
              ),
            ));
          }
        }
        flushGap('end');

        const spanBand = spans.length
          ? h('div', { style: styles.tvAgSpans, 'data-lanes-timeline-spans': '' },
            h('div', { style: styles.tvAgSpansTitle }, translate('timelineSpansTitle')),
            spans.map((track) => {
              const task = taskOf(track);
              const tone = laneOf(task);
              const total = Math.max(1, timelineDays(track.start, track.end));
              const passed = Math.max(0, Math.min(total, timelineDays(track.start, todayKey)));
              const gap = timelineDays(todayKey, track.end);
              const inside = String(todayKey) >= String(track.start) && String(todayKey) <= String(track.end);
              return h('button', {
                key: `s${track.slug}`,
                type: 'button',
                style: { ...styles.tvAgSpan, border: 0, background: 'transparent', color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' },
                'data-lanes-timeline-span': track.slug,
                title: `${nameOf(task)} ${track.start} – ${track.end}`,
                onClick: () => { if (typeof onOpenTask === 'function') onOpenTask(track.slug); },
              },
                h('span', { style: styles.tvAgDate }, h('span', { style: styles.tvAgWeekday }, dayText(track.end))),
                h('span', { style: styles.tvAgSpanBody },
                  h('span', { style: styles.tvAgSpanTop },
                    h('span', { style: styles.tvAgSpanName }, nameOf(task)),
                    h('span', { style: styles.tvAgRight }, gap >= 0
                      ? `${translate('timelineSpanLeft').replace('{n}', String(gap))}`
                      : translate('timelineSpanOver').replace('{n}', String(-gap))),
                  ),
                  h('span', { style: styles.tvAgSpanTrack },
                    h('span', { style: { ...styles.tvAgSpanFill, left: 0, width: `${Math.round((passed / total) * 100)}%`, background: tone } }),
                    inside ? h('span', { style: { ...styles.tvAgSpanNow, left: `${Math.round((passed / total) * 100)}%` } }) : null,
                  ),
                ),
              );
            }),
          )
          : null;

        return h('div', { style: styles.tvRoot, 'data-lanes-timeline': '' },
          toolbar,
          h('div', { style: styles.tvViewport, ref: viewportRef, 'data-lanes-timeline-agenda': '' },
            rows.length || spanBand
              ? h('div', { style: styles.tvAgenda }, rows, spanBand)
              : emptyWindow,
          ),
          h('div', { style: styles.tvLegend, 'data-lanes-timeline-legend': '' },
            h('span', { style: styles.tvLegendItem }, h('span', { style: styles.tvLegendDiamond }), translate('timelineMilestoneLegend')),
            h('span', { style: styles.tvLegendItem }, h('span', { style: styles.tvLegendFlag }), translate('timelineDeadline')),
            h('span', { style: styles.tvLegendItem }, h('span', { style: styles.tvLegendDot }), translate('timelineBlockLegend')),
          ),
        );
      }

      const rows = arranged.map(({ track, depth, childCount }) => {
        const task = taskOf(track);
        const tone = laneOf(task);
        const progress = progressOf(track);
        const bar = barOf(track);
        const open = expanded === track.slug;
        const synthetic = Boolean(track.synthetic);
        const isChild = depth > 0;
        const parentSlug = track.parent;
        const deadline = track.points.find((point) => point.kind === 'deadline');
        const deadlineIn = Boolean(deadline && String(deadline.date) >= win.start && String(deadline.date) <= win.end);
        const overdue = Boolean(deadline && String(deadline.date) < todayKey && task.status !== 'review');
        return h('div', { key: track.slug, style: styles.tvTrack },
          h('div', {
            role: 'button',
            tabIndex: 0,
            'data-lanes-timeline-row': track.slug,
            ...(parentSlug ? { 'data-lanes-timeline-child': parentSlug } : null),
            ...(childCount ? { 'data-lanes-timeline-parent': String(childCount) } : null),
            'aria-expanded': open ? 'true' : 'false',
            'aria-label': `${nameOf(task)} ${dayText(track.start)} – ${dayText(track.end)}`,
            style: { ...styles.tvRow, ...(open ? styles.tvRowExpanded : null) },
            onClick: () => {
              if (synthetic) {
                if (typeof onOpenTask === 'function') onOpenTask(track.slug);
                return;
              }
              setExpanded(open ? null : track.slug);
            },
            onKeyDown: (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (synthetic) {
                  if (typeof onOpenTask === 'function') onOpenTask(track.slug);
                  return;
                }
                setExpanded(open ? null : track.slug);
              }
            },
          },
            h('div', { style: { ...styles.tvRail, width: `${railW}px`, ...(isChild ? { paddingLeft: `${12 + depth * 14}px` } : null) }, 'data-lanes-timeline-rail': '' },
              h('div', { style: styles.tvRailTop },
                isChild ? h('span', { style: styles.tvRailBranch }, '↳') : null,
                h('span', { style: { ...styles.tvRailDot, background: overdue ? 'var(--dsw-alias-state-error-primary)' : tone } }),
                h('span', { style: { ...styles.tvRailTitle, ...(isChild ? styles.tvRailTitleChild : null), ...(overdue ? styles.tvRailTitleOverdue : null) }, title: nameOf(task) }, nameOf(task)),
                childCount ? h('span', { style: styles.tvRailCount, title: translate('timelineChildren').replace('{n}', String(childCount)) }, String(childCount)) : null,
              ),
              h('div', { style: styles.tvRailMeta },
                synthetic
                  ? h('span', null, translate('timelineGroup'))
                  : h('span', null, track.start === track.end ? dayText(track.start) : `${dayText(track.start)}–${dayText(track.end)}`),
                progress ? h('span', { style: { color: 'var(--dsw-alias-label-primary)', fontWeight: 650 } }, `${progress.done}/${progress.total}`) : null,
              ),
            ),
            h('div', { style: { ...styles.tvLane, width: `${canvasW}px` } },
              synthetic ? [
                h('span', { key: 'g', style: { ...styles.tvGroupRule, left: `${bar.left}px`, width: `${bar.width}px` }, 'data-lanes-timeline-group': track.slug }),
                h('span', { key: 'gl', style: { ...styles.tvGroupCap, left: `${bar.left}px` } }),
                h('span', { key: 'gr', style: { ...styles.tvGroupCap, left: `${clampX(bar.left + bar.width)}px` } }),
              ] : [
                h('div', {
                  key: 'bar',
                  style: {
                    ...styles.tvBar,
                    left: `${bar.left}px`,
                    width: `${bar.width}px`,
                    background: `color-mix(in srgb, ${tone} 20%, transparent)`,
                    borderColor: `color-mix(in srgb, ${tone} 62%, transparent)`,
                  },
                  'data-lanes-timeline-bar': track.slug,
                },
                  progress ? h('span', { key: 'fill', style: { ...styles.tvBarFill, width: `${Math.round(progress.ratio * 100)}%`, background: `color-mix(in srgb, ${tone} 68%, transparent)` } }) : null,
                ),
                bar.clippedLeft ? h('span', { key: 'cl', style: { ...styles.tvBarClip, left: '0px', borderRight: `5px solid color-mix(in srgb, ${tone} 60%, transparent)` } }) : null,
                bar.clippedRight ? h('span', { key: 'cr', style: { ...styles.tvBarClip, left: `${canvasW - 6}px`, borderLeft: `5px solid color-mix(in srgb, ${tone} 60%, transparent)` } }) : null,
                deadlineIn ? h('span', { key: 'dl', style: { ...styles.tvDeadline, left: `${clampX(xOf(deadline.date) + px / 2)}px` }, 'data-lanes-timeline-deadline': track.slug }) : null,
                deadlineIn ? h('span', { key: 'df', style: { ...styles.tvDeadlineFlag, left: `${clampX(xOf(deadline.date) + px / 2)}px` } }) : null,
                ...(() => {
                  // One marker per calendar day. A task often carries a
                  // milestone and a timetable block on the same date, and two
                  // marks at the same x just pile up unreadably.
                  const byDate = new Map();
                  for (const point of track.points) {
                    if (String(point.date) < win.start || String(point.date) > win.end) continue;
                    if (point.kind === 'deadline') continue;
                    if (!byDate.has(point.date)) byDate.set(point.date, []);
                    byDate.get(point.date).push(point);
                  }
                  const marks = [];
                  for (const [dayKey, list] of byDate) {
                    const left = clampX(xOf(dayKey) + px / 2);
                    const title = `${dayKey} ${list.map((point) => point.label).filter(Boolean).join(' · ')}`;
                    const hasMilestone = list.some((point) => point.kind === 'milestone');
                    const done = list.some((point) => point.kind === 'milestone' && point.done);
                    if (hasMilestone) {
                      marks.push(h('span', {
                        key: `n${dayKey}`,
                        title,
                        'data-lanes-timeline-node': `${track.slug}:${dayKey}`,
                        style: { ...styles.tvNode, left: `${left}px`, borderColor: tone, background: done ? tone : 'var(--dsw-alias-bg-layer-1)' },
                      }));
                    } else if (px >= 4.5) {
                      marks.push(h('span', {
                        key: `n${dayKey}`,
                        title,
                        'data-lanes-timeline-node': `${track.slug}:${dayKey}`,
                        style: { ...styles.tvBlockNode, left: `${left}px`, borderColor: tone },
                      }));
                    }
                  }
                  return marks;
                })(),
              ],
            ),
          ),
          open && !synthetic ? h('div', { style: styles.tvDetail, 'data-lanes-timeline-detail': track.slug },
            h('div', { style: styles.tvDetailHead },
              h('span', null, `${track.points.length} ${translate('timelineNodes')}`),
              h('button', {
                type: 'button',
                style: styles.tvOpenTask,
                'data-lanes-timeline-open': track.slug,
                onClick: (event) => {
                  if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
                  if (typeof onOpenTask === 'function') onOpenTask(track.slug);
                },
              }, translate('timelineOpenTask')),
            ),
            track.points.map((point, index) => h('div', { key: `d${index}`, style: styles.tvDetailLine },
              h('span', { style: styles.tvDetailDate }, point.date),
              h('span', { style: styles.tvKindChip }, kindLabel(point.kind)),
              h('span', { style: styles.tvDetailLabel }, point.kind === 'deadline' ? translate('timelineDeadline') : point.label),
            )),
          ) : null,
        );
      });

      const board = h('div', { style: { ...styles.tvBoard, width: `${railW + canvasW}px` }, 'data-lanes-timeline-board': '' },
        h('div', { style: { ...styles.tvGrid, left: `${railW}px`, width: `${canvasW}px` }, 'data-lanes-timeline-grid': '' },
          weekends.map((day) => h('span', { key: `w${day.key}`, style: { ...styles.tvWeekend, left: `${day.left}px`, width: `${day.width}px` } })),
          dayLines.map((line) => h('span', { key: `d${line.key}`, style: { ...styles.tvDayLine, left: `${line.left}px` } })),
          weekLines.map((line) => h('span', { key: `k${line.key}`, style: { ...styles.tvWeekLine, left: `${line.left}px` } })),
          monthLines.map((line) => h('span', { key: `m${line.key}`, style: { ...styles.tvMonthLine, left: `${line.left}px` } })),
          todayX !== null ? h('span', { style: { ...styles.tvTodayBand, left: `${todayX - px / 2}px`, width: `${px}px` } }) : null,
          todayX !== null ? h('span', { style: { ...styles.tvTodayLine, left: `${todayX}px` }, 'data-lanes-timeline-today': '' }) : null,
        ),
        h('div', { style: styles.tvHeadRow },
          h('div', { style: { ...styles.tvRailHead, width: `${railW}px` } },
            h('span', null, translate('timelineTasksLabel')),
            h('span', { style: styles.tvRailHeadCount, 'data-lanes-timeline-task-count': '' }, String(arranged.length)),
          ),
          h('div', { style: { ...styles.tvAxis, width: `${canvasW}px` } },
            months.map((month, index) => {
              const withYear = (index === 0 || month.num === 1) && month.width >= (zh ? 72 : 94);
              const heading = withYear ? (zh ? `${month.year}年${month.label}` : `${month.label} ${month.year}`) : month.label;
              return h('div', { key: month.key, style: { ...styles.tvMonth, left: `${month.left}px`, width: `${month.width}px` }, title: heading },
                h('span', null, heading));
            }),
            ticks.map((tick) => h('span', { key: `t${tick.key}`, style: { ...styles.tvTick, ...(tick.major ? styles.tvTickMajor : null), left: `${tick.left}px` } })),
            ticks.map((tick) => (tick.label ? h('span', {
              key: `l${tick.key}`,
              style: {
                ...styles.tvTickLabel,
                ...(tick.weekday ? null : styles.tvTickDay),
                ...(tick.key === todayKey ? styles.tvTickLabelToday : null),
                ...(tick.alignStart ? { transform: 'none' } : null),
                left: `${tick.left}px`,
              },
            }, tick.label) : null)),
            ticks.map((tick) => (tick.weekday ? h('span', { key: `w${tick.key}`, style: { ...styles.tvTickWeekday, ...(tick.key === todayKey ? styles.tvTickWeekdayToday : null), left: `${tick.left}px` } }, tick.weekday) : null)),
            todayX !== null ? h('span', { style: { ...styles.tvTodayCap, left: `${todayX}px` } }) : null,
            brush ? h('span', { style: { ...styles.tvBrush, left: `${Math.min(brush.start, brush.current)}px`, width: `${Math.abs(brush.current - brush.start)}px` } }) : null,
            h('div', {
              style: styles.tvAxisBrush,
              'data-lanes-timeline-brush': '',
              title: translate('timelineBrushHint'),
              onPointerDown: startBrush,
              onPointerMove: moveBrush,
              onPointerUp: endBrush,
              onPointerCancel: () => setBrush(null),
              onDoubleClick: () => { setZoomView(null); setBrush(null); },
            }),
          ),
        ),
        h('div', { style: styles.tvRows }, rows.length ? rows : emptyWindow),
      );

      return h('div', { style: styles.tvRoot, 'data-lanes-timeline': '' },
        toolbar,
        h('div', {
          style: styles.tvViewport,
          ref: viewportRef,
        }, board),
        h('div', { style: styles.tvLegend, 'data-lanes-timeline-legend': '' },
          h('span', { style: styles.tvLegendItem }, h('span', { style: styles.tvLegendDiamond }), translate('timelineMilestoneLegend')),
          h('span', { style: styles.tvLegendItem }, h('span', { style: styles.tvLegendFlag }), translate('timelineDeadline')),
          h('span', { style: styles.tvLegendItem }, h('span', { style: styles.tvLegendDot }), translate('timelineBlockLegend')),
          h('span', { style: styles.tvLegendItem }, h('span', { style: styles.tvLegendLine }), translate('timelineToday')),
        ),
      );
    }

    // ===== § shell =============================================================
    // the three components that mount the app: they own the views, no view owns them
    // =====================================================================

    function Panel(props) {
      useLocaleRevision();
      const [pending, setPending] = React.useState({});
      const [collapsed, setCollapsed] = React.useState({});
      const [actionError, setActionError] = React.useState(null);
      const [view, setView] = React.useState('calendar');
      const [calMode, setCalMode] = React.useState('month');
      const [selectedDay, setSelectedDay] = React.useState(() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      });
      const [range, setRange] = React.useState(null);
      const [detailDay, setDetailDay] = React.useState(null);
      const [settingsOpen, setSettingsOpen] = React.useState(false);
      const [boardSlug, setBoardSlug] = React.useState(null);
      const [editorSlug, setEditorSlug] = React.useState(null);
      const [searchQuery, setSearchQuery] = React.useState('');
      const [statusFilter, setStatusFilter] = React.useState('all');
      const [creating, setCreating] = React.useState(false);
      const sessionId = typeof props?.sessionId === 'string' ? props.sessionId : undefined;
      const { state, refresh } = useLedger(sessionId);
      const data = state.phase === 'ready' ? state.data : null;
      // Apply the ledger's colour overrides before any child renders so the
      // whole panel (list, week, matrix) paints from the same palette.
      applyColors(data?.colors);
      const tasks = Array.isArray(data?.tasks) ? data.tasks : [];
      const materials = Array.isArray(data?.materials) ? data.materials : [];
      const timetable = data?.timetable ?? null;
      const counts = data?.counts ?? {};
      const loadedText = (() => {
        const at = typeof state?.at === 'number' ? state.at : undefined;
        if (at === undefined) return '';
        const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
        return seconds < 5 ? translate('lastLoadedNow') : translate('lastLoaded').replace('{n}', String(seconds));
      })();

      // One keystroke from anywhere in the panel to the new-task form.
      React.useEffect(() => {
        const onKey = (event) => {
          if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'k') {
            event.preventDefault();
            setEditorSlug('');
          }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, []);

      // Search + status filter, shared by all three views. Client-side only —
      // the projection is already in memory — so typing never touches the
      // ledger. The calendar reads the same filtered list the board does: one
      // control row that changes nothing on the calendar would be a control
      // that lies.
      const filteredTasks = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return tasks.filter((task) => {
          if (statusFilter !== 'all' && task.status !== statusFilter) return false;
          if (!q) return true;
          const hay = [task.title, task.slug, task.description, Array.isArray(task.goals) ? task.goals.join(' ') : '']
            .filter((part) => typeof part === 'string' && part)
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        });
      }, [tasks, searchQuery, statusFilter]);
      const filtering = searchQuery.trim() !== '' || statusFilter !== 'all';

      const createLedger = React.useCallback(async () => {
        setActionError(null);
        setCreating(true);
        try {
          const lang = typeof document !== 'undefined' && /^zh/i.test(document?.documentElement?.lang || '') ? 'zh' : 'en';
          const response = await fetch('/lanes/init', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ language: lang }),
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok || body.ok !== true) throw new Error(body.message ?? `HTTP ${response.status}`);
          refresh();
        } catch (error) {
          setActionError(`${translate('createLedgerFailed')}: ${error?.message ?? error}`);
        } finally {
          setCreating(false);
        }
      }, [refresh]);

      // A plain click selects one day. Shift-click extends from the selected day
      // without losing the single-day anchor that "Single day" returns to.
      const pickDay = React.useCallback((key, extend) => {
        if (extend === true) {
          setRange(key >= selectedDay ? { from: selectedDay, to: key } : { from: key, to: selectedDay });
          return;
        }
        setSelectedDay(key);
        setRange(null);
      }, [selectedDay]);

      const clearRange = React.useCallback(() => setRange(null), []);

      // Double-clicking a day cell opens that day's own page; the back button
      // returns to the month grid with the day still selected.
      const openDay = React.useCallback((key) => {
        setDetailDay(key);
        setSelectedDay(key);
        setRange(null);
        setView('day');
      }, []);

      const closeDay = React.useCallback(() => {
        setView('calendar');
      }, []);

      // Opening a task shows its board first: what it links to, its timeline,
      // its milestones and its history. Editing is one action in the board
      // header, not the only thing a task can do.
      const openTask = React.useCallback((slug) => {
        setBoardSlug(typeof slug === 'string' && slug ? slug : '');
      }, []);

      const shiftWeek = React.useCallback(
        (delta) => {
          const at = new Date(`${selectedDay}T00:00:00`);
          if (Number.isNaN(at.getTime())) return;
          at.setDate(at.getDate() + delta * 7);
          setSelectedDay(`${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`);
        },
        [selectedDay],
      );

      const calendarTasks = React.useMemo(() => {
        const from = range?.from ?? selectedDay;
        const to = range?.to ?? selectedDay;
        return filteredTasks.filter((task) => {
          const key = taskDueDate(task);
          if (typeof key !== 'string' || key.length !== 10) return false;
          return key >= from && key <= to;
        });
      }, [filteredTasks, range, selectedDay]);

      const calendarMaterials = React.useMemo(() => {
        const from = range?.from ?? selectedDay;
        const to = range?.to ?? selectedDay;
        return materials.filter((material) => {
          const key = material.date;
          if (typeof key !== 'string' || key.length !== 10) return false;
          return key >= from && key <= to;
        });
      }, [materials, range, selectedDay]);

      const calendarCourses = React.useMemo(() => {
        const from = range?.from ?? selectedDay;
        const to = range?.to ?? selectedDay;
        const days = Array.isArray(timetable?.days) ? timetable.days : [];
        const out = [];
        for (const day of days) {
          if (typeof day?.date !== 'string' || day.date < from || day.date > to) continue;
          for (const item of day.items ?? []) {
            if (tasks.some((task) => taskCoversEvent(task, item.title, day.date))) continue;
            out.push({ ...item, date: day.date });
          }
        }
        return out;
      }, [timetable, range, selectedDay, tasks]);

      const coursesOn = React.useCallback((key) => {
        const days = Array.isArray(timetable?.days) ? timetable.days : [];
        const out = [];
        for (const day of days) {
          if (day?.date !== key) continue;
          for (const item of day.items ?? []) {
            if (tasks.some((task) => taskCoversEvent(task, item.title, key))) continue;
            out.push({ ...item, date: key });
          }
        }
        return out;
      }, [timetable, tasks]);

      const openSource = React.useCallback(async (sourceSession) => {
        setActionError(null);
        if (!canOpenSession()) {
          setActionError(translate('sourceUnavailable'));
          return;
        }
        try {
          await openSessionById(sourceSession);
        } catch {
          setActionError(translate('sourceFailed'));
        }
      }, []);

      const toggleSection = (status) => {
        setCollapsed((current) => ({ ...current, [status]: current[status] !== true }));
      };

      // Returns true when the ledger accepted the closure, false when it refused,
      // so a caller that owns its own surface (the task board) can react instead of
      // guessing from a silent refresh.
      const accept = React.useCallback(
        async (slug, payload) => {
          // A closure is the owner's own words. A caller that has none yet —
          // every list row — is routed to the board, where the form asks for
          // them, instead of sending a request the route will refuse.
          if (!payload?.evidence || !payload?.signoff) {
            openTask(slug);
            return false;
          }
          setActionError(null);
          setPending((current) => ({ ...current, [slug]: true }));
          try {
            // The closure travels in the body: evidence and signoff are the
            // owner's own words and the route refuses a request without them.
            const request = { slug, ...(payload ?? {}) };
            if (sessionId) request.sessionId = sessionId;
            const response = await fetch(COMPLETE_ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json', accept: 'application/json' },
              body: JSON.stringify(request),
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok || body.ok !== true) throw new Error(body.message ?? `HTTP ${response.status}`);
            refresh();
            return true;
          } catch (error) {
            setActionError(`${translate('acceptFailed')}: ${error?.message ?? error}`);
            return false;
          } finally {
            setPending((current) => {
              const next = { ...current };
              delete next[slug];
              return next;
            });
          }
        },
        [openTask, sessionId, refresh],
      );

      // Every task move goes through this one callback, whether it came from a
      // list row, the board's action bar or the task page. `accept` stays its
      // own path because it closes the task rather than changing its state.
      const move = React.useCallback(
        async (slug, id) => {
          const target = MOVES[id];
          if (!target) return;
          if (target.state === null) {
            // Accepting needs the owner's words, so a move that lands on it
            // opens the task where the sign-off form lives instead of closing
            // the task from a list row with nothing typed.
            openTask(slug);
            return;
          }
          setActionError(null);
          setPending((current) => ({ ...current, [slug]: true }));
          try {
            const response = await fetch(TASK_ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json', accept: 'application/json' },
              body: JSON.stringify({ slug, status: target.state }),
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok || body.ok !== true) throw new Error(body.message ?? `HTTP ${response.status}`);
            refresh();
          } catch (error) {
            setActionError(`${translate('actionFailed')}: ${error?.message ?? error}`);
          } finally {
            setPending((current) => {
              const next = { ...current };
              delete next[slug];
              return next;
            });
          }
        },
        [openTask, refresh],
      );

      // Drag a deadline dot onto another day to reschedule it. This reuses the
      // same save route the editor uses, preserving the task's due time.
      const reschedule = React.useCallback(
        async (slug, dateKey) => {
          setActionError(null);
          const task = tasks.find((item) => item.slug === slug);
          const deadline = task && task.dueTime ? `${dateKey} ${task.dueTime}` : dateKey;
          try {
            const response = await fetch(TASK_ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json', accept: 'application/json' },
              body: JSON.stringify({ slug, meta: { deadline } }),
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok || body.ok !== true) throw new Error(body.message ?? `HTTP ${response.status}`);
            refresh();
          } catch (error) {
            setActionError(`${translate('rescheduleFailed')}: ${error?.message ?? error}`);
          }
        },
        [tasks, refresh],
      );

      const note = React.useMemo(() => {
        if (view === 'archive') return null;
        if (state.phase === 'loading') return translate('loading');
        if (state.phase === 'error') {
          if (state.stale !== true || data === null) return `${translate('error')}: ${state.message}`;
        }
        if (data === null) return translate('error');
        if (data.kind === 'absent') return translate('absent');
        if (data.kind === 'inconsistent') return translate('inconsistent');
        if (data.kind === 'no-session') return translate('noSession');
        if (data.kind === 'unbound') return translate('unbound');
        if (data.kind === 'error') return `${translate('error')}: ${data.message ?? ''}`;
        if (tasks.length === 0 && materials.length === 0) return translate('empty');
        return null;
      }, [state, data, tasks.length, materials.length, view]);

      // Settings replaces the whole panel surface rather than floating over it:
      // the gear swaps the panel body for the settings page and the back control
      // returns to the view that was open.
      if (editorSlug !== null) {
        return h(
          'div',
          { style: styles.shell, 'data-lanes-panel': '' },
          h(TaskEditorView, {
            slug: editorSlug,
            tasks,
            onClose: () => setEditorSlug(null),
            onSaved: () => { if (typeof refresh === 'function') refresh(); },
          }),
        );
      }

      if (boardSlug !== null) {
        return h(
          'div',
          { style: styles.shell, 'data-lanes-panel': '' },
          h(TaskBoardView, {
            slug: boardSlug,
            root: data?.root ?? '',
            onClose: () => setBoardSlug(null),
            onEdit: (slug) => setEditorSlug(slug),
            onSaved: () => { if (typeof refresh === 'function') refresh(); },
            onOpenSource: openSource,
            onAccept: accept,
            pending: pending[boardSlug] === true,
          }),
        );
      }

      if (settingsOpen === true) {
        return h(
          'div',
          { style: styles.shell, 'data-lanes-panel': '' },
          h(SettingsView, {
            root: data?.root ?? '',
            goalProgress: data?.goalProgress,
            onClose: () => setSettingsOpen(false),
            onSaved: () => { if (typeof refresh === 'function') refresh(); },
            onRefresh: () => { if (typeof refresh === 'function') refresh(); },
          }),
        );
      }

      return h(
        'div',
        { style: styles.shell, 'data-lanes-panel': '' },
        data === null || data.kind !== 'ready'
          ? null
          : h(
              'div',
              { style: styles.toolbar, 'data-lanes-toolbar': '' },
              // A view switcher, not an ARIA tablist: History and the day page are
              // views too but have no tab, and the views are not a single tabpanel,
              // so `role="tab"` promised a structure the panel does not have.
              h(
                'div',
                { 'data-lanes-tabs': '' },
                h(Segmented, {
                  items: [
                    { id: 'calendar', label: translate('calendar') },
                    { id: 'board', label: translate('tabBoard') },
                    { id: 'matrix', label: translate('tabMatrix') },
                  ],
                  value: view,
                  onPick: (id) => setView(id),
                  dataAttr: 'data-lanes-tab',
                  label: translate('viewsLabel'),
                }),
              ),
              h(
                'div',
                { style: styles.toolbarActions },
                h(
                  'button',
                  {
                    type: 'button',
                    style: styles.iconButton,
                    'data-lanes-task-new': '',
                    title: translate('newTask'),
                    'aria-label': translate('newTask'),
                    onClick: () => setEditorSlug(''),
                  },
                  h(PlusIcon, { size: 14 }),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    style: styles.iconButton,
                    'data-lanes-archive-open': '',
                    title: translate('history'),
                    'aria-label': translate('history'),
                    onClick: () => setView('archive'),
                  },
                  h(ClockIcon, { size: 14 }),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    style: styles.iconButton,
                    'data-lanes-settings-open': '',
                    title: translate('settingsTitle'),
                    'aria-label': translate('settingsTitle'),
                    onClick: () => setSettingsOpen(true),
                  },
                  h(GearIcon, { size: 14 }),
                ),
              ),
            ),
        // One control row for all three views, in one order: search, status
        // chips, then the view's own exclusive switch pushed to the right. The
        // calendar used to keep its Month/Week/Timeline switch on a row of its
        // own and no search at all, so every view opened on a differently shaped
        // set of controls. The order is fixed here; only the trailing switch is
        // conditional.
        data === null || data.kind !== 'ready' || !FILTERED_VIEWS.includes(view)
          ? null
          : h(
              'div',
              { style: styles.filterRow, 'data-lanes-filter-row': '' },
              h('input', {
                type: 'search',
                value: searchQuery,
                placeholder: translate('searchPlaceholder'),
                'aria-label': translate('searchPlaceholder'),
                'data-lanes-search': '',
                style: styles.searchInput,
                onChange: (event) => setSearchQuery(event.target.value),
              }),
              h(
                'div',
                { style: styles.filterChips, role: 'group', 'aria-label': translate('filterAll') },
                // One status row, not two: the filter chips carry the counts, so a
                // long queue is navigated by filtering to a status instead of by a
                // second row of badges that scrolled with the list.
                ['all', ...ORDER].map((status) =>
                  h(Chip, {
                    key: status,
                    id: status,
                    label: status === 'all' ? translate('filterAll') : translate(status),
                    count: status === 'all' ? tasks.length : (counts[status] ?? 0),
                    active: statusFilter === status,
                    onPick: setStatusFilter,
                    dataAttr: 'data-lanes-filter',
                  }),
                ),
              ),
              view !== 'calendar'
                ? null
                : h(
                    'div',
                    { style: styles.filterTrail, 'data-lanes-calendar-modes': '' },
                    h(Segmented, {
                      items: [
                        { id: 'month', label: translate('calMonth') },
                        { id: 'week', label: translate('calWeek') },
                        { id: 'timeline', label: translate('calTimeline') },
                      ],
                      value: calMode,
                      onPick: (id) => setCalMode(id),
                      dataAttr: 'data-lanes-calendar-mode',
                      label: translate('calendar'),
                      size: 'sm',
                    }),
                  ),
            ),
        data !== null && data.kind === 'ready' && filtering && filteredTasks.length === 0 && FILTERED_VIEWS.includes(view)
          ? h('div', { style: styles.note, 'data-lanes-no-match': '' }, translate('noMatch'))
          : null,
        state.phase === 'error' && data !== null
          ? h('div', { style: { ...styles.note, color: TONE.error }, 'data-lanes-stale': '' }, translate('stale'))
          : null,
        data === null || data.kind !== 'ready' || view !== 'board' || filtering
          ? null
          : h(FocusStrip, { focus: data.focus, capacity: data.capacity, onOpenTask: openTask, onMove: move, onAccept: accept, pending }),
        data === null || data.kind !== 'ready' || view !== 'calendar' || calMode !== 'month'
          ? null
          : h(Calendar, { tasks: filteredTasks, materials, timetable, onDayClick: pickDay, onDayOpen: openDay, range, selectedDay, onReschedule: reschedule }),
        data === null || data.kind !== 'ready' || view !== 'calendar' || calMode !== 'month'
          ? null
          : h(
              'div',
              { style: styles.agendaHead, 'data-lanes-range-bar': '' },
              h(
                'span',
                { style: styles.agendaTitle },
                h(
                  'span',
                  { style: styles.agendaDate },
                  range === null ? selectedDay : `${range.from} → ${range.to}`,
                  range === null
                    ? h('span', { key: 'rel', style: styles.agendaRel, 'data-lanes-agenda-rel': '' }, relativeDayLabel(selectedDay))
                    : null,
                ),
                h('span', { style: styles.agendaCount }, String(calendarTasks.length)),
              ),
              range !== null
                ? h('button', { type: 'button', style: styles.rangeClear, onClick: clearRange }, translate('rangeClear'))
                : null,
            ),
        note !== null
          ? h(
              'div',
              {
                style:
                  state.phase === 'error' || data?.kind === 'error' || data?.kind === 'inconsistent'
                    ? { ...styles.note, color: TONE.error }
                    : styles.note,
                'data-lanes-note': '',
              },
              h('div', null, note),
              data?.kind === 'absent'
                ? h(
                    'div',
                    { 'data-lanes-ledger-empty': '' },
                    h('div', { style: styles.emptyHint }, translate('createLedgerHint')),
                    h(
                      'button',
                      {
                        type: 'button',
                        style: styles.createLedger,
                        'data-lanes-ledger-create': '',
                        disabled: creating === true,
                        onClick: createLedger,
                      },
                      creating === true ? translate('creatingLedger') : translate('createLedger'),
                    ),
                  )
                : null,
            )
          : view === 'archive'
            ? h(ArchiveView, { onClose: () => setView('calendar'), onRestored: () => { if (typeof refresh === 'function') refresh(); } })
          : view === 'matrix'
            ? h(MatrixView, { tasks: filteredTasks, onAccept: accept, onMove: move, pending, scoring: data?.scoring, onOpenTask: openTask, onSaved: () => { if (typeof refresh === 'function') refresh(); } })
            : view === 'calendar'
              ? calMode === 'week'
                ? h(WeekView, { anchor: selectedDay, timetable, tasks: filteredTasks, onDayClick: pickDay, onShiftWeek: shiftWeek })
                : calMode === 'timeline'
                  ? (typeof React.Component === 'function'
                      ? h(PanelErrorBoundary, { fallback: h('div', { style: styles.tvEmpty, 'data-lanes-timeline-error': '' }, `${translate('timelineError')}.`) }, h(TimelineView, { tasks: filteredTasks, timetable, onOpenTask: openTask, wide: true }))
                      : h(TimelineView, { tasks: filteredTasks, timetable, onOpenTask: openTask, wide: true }))
                  : h(DateDetails, {
                      tasks: calendarTasks,
                      materials: calendarMaterials,
                      courses: calendarCourses,
                      singleDay: range === null,
                      onOpenSource: openSource,
                      onOpenTask: openTask,
                      onMove: move,
                      onAccept: accept,
                      pending,
                    })
                  : view === 'day'
                    ? h(
                        'div',
                        { style: { display: 'flex', flexDirection: 'column', gap: '6px', flex: '1 1 auto', minHeight: 0 }, 'data-lanes-day-page': '' },
                        h(ViewHeader, {
                          title: detailDay ?? selectedDay,
                          subtitle: relativeDayLabel(detailDay ?? selectedDay),
                          onBack: closeDay,
                          backLabel: translate('dayBack'),
                          backAttr: 'data-lanes-day-back',
                          dataAttr: 'data-lanes-day-head',
                        }),
                        h(DateDetails, {
                          tasks: tasks.filter((task) => taskDueDate(task) === (detailDay ?? selectedDay)),
                          materials: materials.filter((material) => material.date === (detailDay ?? selectedDay)),
                          courses: coursesOn(detailDay ?? selectedDay),
                          singleDay: true,
                          onOpenSource: openSource,
                          onOpenTask: openTask,
                          onMove: move,
                          onAccept: accept,
                          pending,
                        }),
                      )
                    : h(
                        'div',
                        { style: styles.body },
                        ORDER.map((status) =>
                          h(Section, {
                            key: status,
                            status,
                            tasks: filteredTasks.filter((task) => task.status === status),
                            onAccept: accept,
                            onMove: move,
                            pending,
                            collapsed: collapsed[status] === true,
                            onToggle: toggleSection,
                            onOpenTask: openTask,
                          }),
                        ),
                      ),
        actionError === null ? null : h('div', { style: styles.note }, actionError),
        h(
          'div',
          { style: styles.footer },
          h('span', { style: styles.path, title: data?.root ?? '' }, data?.root ?? ''),
          h(
            'span',
            { style: { display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 } },
            // The panel polls every 5 s while visible, so this re-renders on its
            // own; a silent poll is otherwise indistinguishable from a stale one.
            h('span', { style: { color: 'var(--dsw-alias-label-tertiary)' }, 'data-lanes-loaded': '' }, loadedText),
            h('button', { type: 'button', style: styles.action, onClick: refresh }, translate('refresh')),
          ),
        ),
      );
    }

    // React only lets a class component be an error boundary. The headless test
    // shim has no `React.Component`, so there it degrades to a pass-through.
    const PanelErrorBoundary = (() => {
      const Base = typeof React.Component === 'function' ? React.Component : null;
      if (!Base) return function Passthrough({ children }) { return children ?? null; };
      return class PanelErrorBoundary extends Base {
        constructor(props) {
          super(props);
          this.state = { error: null };
        }
        static getDerivedStateFromError(error) {
          return { error };
        }
        componentDidCatch(error, info) {
          reportClientError('panel.render', error, info);
        }
        render() {
          if (this.state.error) {
            if (this.props.fallback !== undefined) return this.props.fallback;
            return h('div', { style: { padding: '12px', fontSize: '12px', lineHeight: 1.5, whiteSpace: 'pre-wrap', color: 'var(--dsw-alias-state-error-primary)' }, 'data-lanes-error': '' }, `dsh-lanes error: ${this.state.error?.message ?? this.state.error}`);
          }
          return this.props.children ?? null;
        }
      };
    })();

    function ComposerLauncher({ sessionId }) {
      useLocaleRevision();
      const foreground = useForegroundSession();
      React.useEffect(() => {
        publishForegroundSession(sessionId);
      }, [sessionId]);
      const request = useFloatingRequest();
      const [highlighted, setHighlighted] = React.useState(false);
      const expanded = Boolean(request) && (foreground === null || foreground === sessionId);
      return h('button', {
        type: 'button',
        'data-lanes-launcher': '',
        'aria-label': translate('launcherLabel'),
        'aria-expanded': expanded,
        onClick: () => updateFloatingRequest(expanded ? null : { sessionId, token: ++floatingRequestSequence }),
        onMouseEnter: () => setHighlighted(true),
        onMouseLeave: () => setHighlighted(false),
        onFocus: () => setHighlighted(true),
        onBlur: () => setHighlighted(false),
        style: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 8px', border: 0, borderRadius: 6, background: expanded || highlighted ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent', color: 'var(--dsw-alias-label-secondary)', opacity: expanded || highlighted ? 1 : 0.8, font: 'inherit', fontSize: '13px', fontWeight: 400, fontVariantNumeric: 'normal', letterSpacing: 'normal', lineHeight: 'inherit', cursor: 'pointer' },
      }, h(BookIcon), translate('launcher'));
    }

    function FloatingOverlay() {
      useLocaleRevision();
      const request = useFloatingRequest();
      const foreground = useForegroundSession();
      const [layout, setLayout] = React.useState(initialLayout);
      const layoutRef = React.useRef(layout);
      const dragRef = React.useRef(null);
      const resizeRef = React.useRef(null);
      layoutRef.current = layout;

      React.useEffect(() => {
        const onResize = () => setLayout((current) => clampLayout(current));
        const onMove = (event) => {
          const drag = dragRef.current;
          if (drag && drag.pointerId === event.pointerId) {
            const next = clampLayout({ ...layoutRef.current, x: drag.x + event.clientX - drag.clientX, y: drag.y + event.clientY - drag.clientY });
            layoutRef.current = next;
            setLayout(next);
            return;
          }
          const resize = resizeRef.current;
          if (resize && resize.pointerId === event.pointerId) {
            const next = clampLayout({ ...layoutRef.current, width: resize.width + event.clientX - resize.clientX, height: resize.height + event.clientY - resize.clientY });
            layoutRef.current = next;
            setLayout(next);
          }
        };
        const onEnd = (event) => {
          const active = dragRef.current?.pointerId === event.pointerId || resizeRef.current?.pointerId === event.pointerId;
          if (!active) return;
          dragRef.current = null;
          resizeRef.current = null;
          saveLayout(layoutRef.current);
        };
        window.addEventListener('resize', onResize);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onEnd);
        window.addEventListener('pointercancel', onEnd);
        return () => {
          window.removeEventListener('resize', onResize);
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onEnd);
          window.removeEventListener('pointercancel', onEnd);
          dragRef.current = null;
          resizeRef.current = null;
        };
      }, []);

      if (!request) return null;
      const close = () => {
        if (floatingRequest?.token === request.token) updateFloatingRequest(null);
      };
      const moveByKeyboard = (event) => {
        const deltas = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] };
        const delta = deltas[event.key];
        if (!delta) return;
        event.preventDefault();
        const next = clampLayout({ ...layoutRef.current, x: layoutRef.current.x + delta[0], y: layoutRef.current.y + delta[1] });
        layoutRef.current = next;
        setLayout(next);
        saveLayout(next);
      };
      const startResize = (event) => {
        if (event.button !== 0) return;
        resizeRef.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, width: layoutRef.current.width, height: layoutRef.current.height };
        event.preventDefault();
      };
      return h('div', {
        'data-lanes-overlay': '',
        style: { position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 80 },
      }, h('section', {
        role: 'region',
        'aria-label': translate('title'),
        style: { position: 'absolute', left: layout.x, top: layout.y, width: layout.width, height: layout.height, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', borderRadius: 14, border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', boxShadow: '0 12px 40px rgba(0, 0, 0, 0.28), 0 2px 8px rgba(0, 0, 0, 0.12)' },
      }, h('div', {
        style: { display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      }, h('div', {
        role: 'button', tabIndex: 0, 'aria-label': translate('move'), title: translate('move'),
        onKeyDown: moveByKeyboard,
        onPointerDown: (event) => {
          if (event.button !== 0) return;
          dragRef.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, x: layoutRef.current.x, y: layoutRef.current.y };
          event.preventDefault();
        },
        style: { display: 'flex', flex: 1, alignItems: 'center', gap: 7, minWidth: 0, cursor: 'grab', touchAction: 'none', userSelect: 'none', fontWeight: 600 },
      }, h(BookIcon), translate('title')), h('button', {
        type: 'button', 'aria-label': translate('close'), title: translate('close'), onClick: close,
        style: { border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 18 },
      }, '×')), h('div', { style: { flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column' } }, h(Panel, { key: request.token, sessionId: foreground ?? request.sessionId })), h('div', {
        role: 'separator',
        'aria-label': translate('resize'),
        title: translate('resize'),
        'data-lanes-resize': '',
        onPointerDown: startResize,
        style: { position: 'absolute', right: 0, bottom: 0, width: 16, height: 16, display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', padding: 3, cursor: 'nwse-resize', touchAction: 'none', color: 'var(--dsw-alias-label-secondary)', opacity: 0.6 },
      }, h('svg', { width: 10, height: 10, viewBox: '0 0 10 10', 'aria-hidden': 'true' },
        h('path', { d: 'M9 1 1 9M9 5 5 9', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', fill: 'none' })))));
    }

    // ===== § register ==========================================================
    // the host registration the module exports
    // =====================================================================

    return {
      name: 'lanes-panel',
      inject: ['slots'],
      apply(ctx) {
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && !window.__lanesErrorHooks) {
          // HMR can apply this plugin more than once in a page; install the
          // global listeners only once so a single browser error logs one line.
          window.__lanesErrorHooks = true;
          window.addEventListener('error', (event) => reportClientError('window.error', event?.error ?? event?.message));
          window.addEventListener('unhandledrejection', (event) => reportClientError('window.unhandledrejection', event?.reason));
        }
        ctx.inject(['locale'], (owner) => {
          const service = owner.get('locale');
          if (service === undefined) return;
          owner.effect(
            () => {
              const disposers = [];
              localeService = service;
              try {
                const dispose = service.register(LOCALE_NAMESPACE, 'en', MESSAGES.en);
                if (typeof dispose === 'function') disposers.push(dispose);
              } catch {}
              try {
                const dispose = service.register(LOCALE_NAMESPACE, 'zh', MESSAGES.zh);
                if (typeof dispose === 'function') disposers.push(dispose);
              } catch {}
              try {
                localeTranslate = service.bind(LOCALE_NAMESPACE);
              } catch {
                localeTranslate = null;
              }
              return () => {
                for (const dispose of disposers.reverse()) {
                  try {
                    dispose();
                  } catch {}
                }
                if (localeService === service) {
                  localeService = null;
                  localeTranslate = null;
                }
              };
            },
            'lanes.locale',
          );
        });

        // Session navigation moved from `sessions.open(id)` to
        // `uiWorkspace.openSession(id)` in 0.3. Both are subscribed, and the
        // availability check prefers uiWorkspace so one bundle serves either
        // runtime.
        ctx.inject(['uiWorkspace'], (owner) => {
          const service = owner.get('uiWorkspace');
          if (service === undefined) return;
          owner.effect(() => {
            navigationService = service;
            return () => {
              if (navigationService === service) navigationService = null;
            };
          }, 'lanes.ui-workspace');
        });

        ctx.inject(['sessions'], (owner) => {
          const service = owner.get('sessions');
          if (service === undefined) return;
          owner.effect(() => {
            sessionService = service;
            return () => {
              if (sessionService === service) sessionService = null;
            };
          }, 'lanes.sessions');
        });

        ctx.inject(['sidebarRightTabs'], (owner) => {
          const tabs = owner.get('sidebarRightTabs');
          if (tabs === undefined) return;
          owner.effect(
            () =>
              tabs.register({
                id: TYPE_ID,
                kind: KIND,
                title: () => translate('title'),
                // Two icon slots, because the hosts disagree. Up to 0.2 the tab
                // strip read `definition.icon` as a thunk; 0.3 draws tab labels
                // only and ignores that field, reading `icon` off each guide
                // entry instead — as a component it renders itself. Declaring
                // both keeps the book in the sidebar on either runtime; an
                // unknown field is inert, so neither host minds the other's.
                icon: () => h(BookIcon),
                keepMounted: true,
                guide: [
                  {
                    order: 100,
                    icon: BookIcon,
                    title: () => translate('title'),
                    description: () => translate('description'),
                  },
                ],
              }),
            'lanes.tab-type',
          );
        });

        ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register(
            {
              name: 'conversation.composer.dock',
              id: 'dsh-lanes:launcher',
              order: 2,
            },
            ComposerLauncher,
          ),
        );

        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'dsh-lanes:floating' },
            FloatingOverlay,
          ),
        );

        ctx.slots.inject('sidebar.right.pane.tab', () =>
          ctx.slots.register(
            {
              name: 'sidebar.right.pane.tab',
              key: TYPE_ID,
            },
            Panel,
          ),
        );

        // Appears as a section in DSH's Settings dialog. `ctx.slots.inject`
        // only runs while the settings shell declares the slot, so a deployment
        // without that shell stays untouched.
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: 'dsh-lanes',
              order: 40,
              label: () => translate('settingsTitle'),
            },
            LanesSettingsSection,
          ),
        );
      },
    };
  },
});
