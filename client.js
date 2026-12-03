window.__ModuleLoader__.load({
  id: 'dsh-rails',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const TYPE_ID = 'dsh-rails:ledger';
    const KIND = 'rails';
    const ROUTE = '/rails/projection';
    const ORDER = ['doing', 'todo', 'review', 'blocked'];
    const VISIBLE_REFRESH_MS = 5000;

    const TONE = {
      doing: '#3b82f6',
      todo: '#94a3b8',
      review: '#a855f7',
      blocked: '#ef4444',
      accept: 'var(--dsw-alias-state-success-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
    };

    // Rail tone: A = hard external judge, B = main line, C = craft, D = no judge.
    // Every tone is a DSH alias token so the panel follows light/dark skins.
    const RAIL_TONE = {
      A: 'var(--dsw-alias-state-error-primary)',
      B: 'var(--dsw-alias-state-business-primary)',
      C: 'var(--dsw-alias-state-done-primary)',
      D: 'var(--dsw-alias-state-idle-primary)',
    };
    const RAIL_LABEL = { A: '硬裁判', B: '主线', C: '创作', D: '无裁判' };

    const LOCALE_NAMESPACE = 'rails-panel';
    const MESSAGES = {
      zh: {
        title: '待办账本',
        description: '当前目录的账本：进行中、待办、待复核、受阻',
        loading: '正在读取账本…',
        absent: '当前目录没有 _todo/ 或 todo/ 账本',
        inconsistent: '账本不一致：队列、索引与任务详情对不上',
        error: '读取账本失败',
        stale: '下面是上一次成功读取的结果，正在重试…',
        noSession: '选择一个会话后查看其目录的账本',
        unbound: '此会话目录尚不可用；会话加载后将自动重试',
        empty: '此账本没有已登记的未完成任务；已归档任务不在此显示',
        refresh: '刷新',
        accept: '通过',
        accepting: '处理中…',
        acceptFailed: '接受失败',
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
        jumpTo: '跳到',
        calendar: '日历',
        prevMonth: '上个月',
        nextMonth: '下个月',
        thisMonth: '今天',
        pickerLabel: '选择月份',
        prevYear: '上一年',
        nextYear: '下一年',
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
        rail: '轨',
        tabBoard: '全部',
        tabRecent: '最近',
        tabMatrix: '四象限',
        matrixEmpty: '还没有可画的任务',
        matrixHint: '每个圆点是一个待办，点开看详情',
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
        profileLoadFailed: '读取画像失败',
        profileSaveFailed: '保存失败',
        profileScoring: '评分参数（高级）',
        scoreGoalFactor: '目标系数',
        scoreLeverageMax: '依赖上限',
        scoreUnlinked: '未挂目标分',
        scoreUrgentAt: '紧急分界',
        scoreImportantAt: '重要分界',
        scoreFocusHours: '每日专注小时',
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
        weekOfTerm: '第 {n} 周',
        weekNoClass: '这一周没有课',
        weekGridLabel: '周视图课表',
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
        description: "This directory's ledger: in progress, to do, awaiting review, blocked",
        loading: 'Reading the ledger…',
        absent: 'No _todo/ or todo/ ledger in this directory',
        inconsistent: 'Ledger is inconsistent: queue, index and task files disagree',
        error: 'Could not read the ledger',
        stale: 'Showing the last successful read; retrying…',
        noSession: 'Select a conversation to view its directory’s ledger',
        unbound: 'This session directory is not available yet; retrying as the session loads',
        empty: 'No active tasks registered in this ledger; archived tasks are not shown',
        refresh: 'Refresh',
        accept: 'Accept',
        accepting: 'Accepting…',
        acceptFailed: 'Could not accept',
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
        jumpTo: 'Jump to',
        calendar: 'Calendar',
        prevMonth: 'Previous month',
        nextMonth: 'Next month',
        thisMonth: 'Today',
        pickerLabel: 'Choose month',
        prevYear: 'Previous year',
        nextYear: 'Next year',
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
        rail: 'Rail',
        tabBoard: 'All',
        tabRecent: 'Recent',
        tabMatrix: 'Matrix',
        matrixEmpty: 'No tasks to plot yet',
        matrixHint: 'Each dot is one task — tap it for details',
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
        profileLoadFailed: 'Could not load the profile',
        profileSaveFailed: 'Could not save',
        profileScoring: 'Scoring (advanced)',
        scoreGoalFactor: 'Goal factor',
        scoreLeverageMax: 'Leverage max',
        scoreUnlinked: 'Unlinked score',
        scoreUrgentAt: 'Urgent split',
        scoreImportantAt: 'Important split',
        scoreFocusHours: 'Focus h/day',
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
    let sessionService = null;

    function translate(key) {
      if (typeof localeTranslate === 'function') {
        try {
          const value = localeTranslate(key);
          if (typeof value === 'string' && value !== key) return value;
        } catch {}
      }
      return MESSAGES.en[key] ?? key;
    }

    function useLocaleRevision() {
      const [, setRevision] = React.useState(0);
      React.useEffect(() => {
        if (typeof localeService?.subscribe !== 'function') return undefined;
        return localeService.subscribe(() => setRevision((value) => value + 1));
      }, []);
    }

    async function load(sessionId, signal) {
      const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
      const response = await fetch(`${ROUTE}${query}`, { signal, headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    }

    const styles = {
      shell: { position: 'relative', display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', minHeight: 0, minWidth: 0, flex: '1 1 auto', fontSize: '12px', color: 'var(--dsw-alias-label-primary)' },
      header: { display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 },
      counts: { display: 'flex', gap: '6px', flexWrap: 'wrap', flexShrink: 0, fontVariantNumeric: 'tabular-nums' },
      chip: { padding: '1px 6px', borderRadius: '999px', background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l1)' },
      body: { display: 'flex', flexDirection: 'column', gap: '10px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overflowX: 'hidden', overscrollBehavior: 'contain', scrollbarGutter: 'stable', paddingRight: 4 },
      sectionTitle: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', textTransform: 'uppercase', letterSpacing: '.04em', fontSize: '10px', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' },
      sectionToggle: { width: '100%', background: 'transparent', border: 0, padding: 0, font: 'inherit', cursor: 'pointer', textAlign: 'left' },
      chevron: { width: '10px', flexShrink: 0, opacity: 0.8 },
      sectionLabel: { display: 'flex', alignItems: 'center', gap: '5px', flex: '1 1 auto', minWidth: 0 },
      dot: { width: '7px', height: '7px', borderRadius: '50%', display: 'inline-block' },
      countPill: { padding: '0 6px', borderRadius: '999px', fontSize: '10px', fontWeight: 600, background: 'var(--dsw-alias-bg-layer-2)' },
      list: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '4px' },
      item: { display: 'flex', flexDirection: 'column', gap: '1px', padding: '3px 6px', borderRadius: '6px', background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l1)' },
      itemTitle: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      itemMeta: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' },
      accept: { background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '999px', padding: '0 8px', font: 'inherit', fontSize: '10px', cursor: 'pointer' },
      slug: { color: 'var(--dsw-alias-label-secondary)', fontSize: '10px', fontFamily: 'var(--dsw-alias-font-mono, ui-monospace, monospace)' },
      note: { color: 'var(--dsw-alias-label-secondary)', padding: '6px 0', flexShrink: 0 },
      footer: { display: 'flex', justifyContent: 'space-between', gap: '8px', color: 'var(--dsw-alias-label-secondary)', fontSize: '10px', flexShrink: 0, paddingRight: 16 },
      path: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', direction: 'rtl', textAlign: 'left' },
      action: { background: 'transparent', border: '0', padding: 0, color: 'inherit', font: 'inherit', textDecoration: 'underline', cursor: 'pointer' },
      calendar: { position: 'relative', display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: 0, padding: '10px 10px 8px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '12px', background: 'var(--dsw-alias-bg-layer-2)' },
      monthTrigger: { display: 'inline-flex', alignItems: 'baseline', gap: '6px', minWidth: 0, padding: '0 4px', margin: '0 -4px', border: 0, borderRadius: '6px', background: 'transparent', font: 'inherit', cursor: 'pointer', outlineOffset: '1px' },
      monthTriggerHover: { background: 'var(--dsw-alias-interactive-bg-hover)' },
      monthPicker: { position: 'absolute', top: '42px', left: '0', right: '0', bottom: '4px', zIndex: 20, display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '12px', background: 'var(--dsw-alias-bg-layer-1)', boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)', animation: 'railsZoomIn 0.18s ease-out' },
      pickerYearRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' },
      pickerYear: { fontVariantNumeric: 'tabular-nums', fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      pickerGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gridTemplateRows: 'repeat(4, minmax(0, 1fr))', gap: '6px', flex: '1 1 auto' },
      pickerMonth: { padding: '6px 0', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '10px', background: 'var(--dsw-alias-bg-layer-2)', font: 'inherit', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', outlineOffset: '1px' },
      pickerMonthActive: { background: 'var(--dsw-alias-state-business-primary)', color: 'var(--dsw-alias-label-on-color)', fontWeight: 600 },
      gridRow: { display: 'contents' },
      cellMore: { fontSize: '8px', lineHeight: '10px', fontWeight: 600, color: 'var(--dsw-alias-label-tertiary)' },
      agendaRel: { fontSize: '10px', fontWeight: 500, color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap' },
      calendarTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '0 2px 2px' },
      calendarMonth: { fontVariantNumeric: 'tabular-nums', fontWeight: 700, fontSize: '17px', letterSpacing: '-.01em', color: 'var(--dsw-alias-label-primary)', lineHeight: '22px' },
      calendarYear: { fontVariantNumeric: 'tabular-nums', fontWeight: 500, fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', lineHeight: '22px' },
      calendarLunar: { fontSize: '10px', lineHeight: '14px', color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      calendarNav: { display: 'flex', alignItems: 'center', gap: '0px', flexShrink: 0, padding: '2px', borderRadius: '8px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)' },
      navButton: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px', padding: 0, background: 'transparent', border: 0, borderRadius: '6px', font: 'inherit', fontSize: '15px', lineHeight: 1, color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', outlineOffset: '1px' },
      navHover: { background: 'var(--dsw-alias-interactive-bg-hover)', color: 'var(--dsw-alias-label-primary)' },
      todayButton: { height: '22px', padding: '0 6px', background: 'transparent', border: 0, borderRadius: '6px', font: 'inherit', fontSize: '10px', fontWeight: 600, lineHeight: 1, color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', outlineOffset: '1px' },
      grid: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', rowGap: '1px', columnGap: '0px' },
      weekday: { textAlign: 'center', fontSize: '10px', fontWeight: 600, letterSpacing: 0, color: 'var(--dsw-alias-label-tertiary)', padding: '0 0 2px', lineHeight: '16px' },
      weekdayRest: { color: 'var(--dsw-alias-label-quaternary)' },
      cell: { position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: '0px', padding: '2px 0 3px', minHeight: '38px', minWidth: 0, width: '100%', border: 0, borderRadius: '8px', background: 'transparent', font: 'inherit', fontSize: '13px', fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-primary)', textAlign: 'center', cursor: 'default', outlineOffset: '-1px', transition: 'background-color .12s ease, box-shadow .12s ease' },
      cellInteractive: { cursor: 'pointer' },
      cellHover: { background: 'var(--dsw-alias-interactive-bg-hover)' },
      cellBlank: { minHeight: '38px' },
      cellOutside: { color: 'var(--dsw-alias-label-quaternary)' },
      cellDay: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px', height: '22px', borderRadius: '999px', lineHeight: 1, padding: '0 2px' },
      cellToday: { color: 'var(--dsw-alias-state-business-primary)', boxShadow: 'inset 0 0 0 1.5px var(--dsw-alias-state-business-primary)', fontWeight: 700 },
      cellDaySelected: { background: 'var(--dsw-alias-state-business-primary)', color: 'var(--dsw-alias-label-on-color)', boxShadow: 'none', fontWeight: 700 },
      cellDayRange: { background: 'var(--dsw-alias-state-business-tertiary)', color: 'var(--dsw-alias-label-primary)', fontWeight: 600 },
      cellBusy: { fontWeight: 600 },
      cellMark: { maxWidth: '100%', fontSize: '9px', lineHeight: '11px', color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      cellMarkFestival: { color: 'var(--dsw-alias-state-error-primary)' },
      cellMarkTerm: { color: 'var(--dsw-alias-state-business-primary)' },
      cellDots: { position: 'absolute', bottom: '1px', left: 0, right: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2px', pointerEvents: 'none' },
      cellDot: { width: '4px', height: '4px', borderRadius: '50%', display: 'inline-block' },
      calendarHint: { display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '4px', flexShrink: 0, marginTop: '2px', paddingTop: '6px', borderTop: '1px solid var(--dsw-alias-border-l1)', fontSize: '10px', lineHeight: '16px', color: 'var(--dsw-alias-label-tertiary)' },
      hintKey: { padding: '0 4px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '4px', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)', fontFamily: 'var(--dsw-alias-font-mono, ui-monospace, monospace)', fontSize: '9px', lineHeight: '14px' },
      agendaHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexShrink: 0, paddingTop: '6px', marginTop: '2px', borderTop: '1px solid var(--dsw-alias-border-l1)' },
      agendaTitle: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 },
      agendaDate: { fontSize: '12px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
      agendaCount: { fontSize: '10px', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)', background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '999px', padding: '0 6px', lineHeight: '14px' },
      railPill: { flexShrink: 0, fontSize: '9px', padding: '0 4px', borderRadius: '999px', border: '1px solid', lineHeight: '14px' },
      dueText: { flexShrink: 0, fontSize: '10px', fontVariantNumeric: 'tabular-nums' },
      tabs: { display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0, padding: '2px', borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-2)' },
      tab: { flex: '1 1 auto', padding: '3px 8px', background: 'transparent', border: 0, borderRadius: '6px', font: 'inherit', fontSize: '11px', fontWeight: 500, lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', whiteSpace: 'nowrap' },
      tabActive: { background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', fontWeight: 600, boxShadow: '0 1px 2px rgba(0, 0, 0, 0.12)' },
      rangeClear: { flexShrink: 0, padding: '0 6px', background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '999px', font: 'inherit', fontSize: '10px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer' },
      cellPicked: { background: 'var(--dsw-alias-state-business-tertiary)', color: 'var(--dsw-alias-label-primary)' },
      cellAnchor: { boxShadow: 'inset 0 0 0 1px var(--dsw-alias-state-business-primary)' },
      detailSection: { display: 'flex', flexDirection: 'column', gap: '4px' },
      emptyState: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', padding: '18px 10px', borderRadius: '10px', border: '1px dashed var(--dsw-alias-border-l1)', color: 'var(--dsw-alias-label-secondary)', textAlign: 'center' },
      emptyGlyph: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '26px', height: '26px', borderRadius: '50%', background: 'var(--dsw-alias-interactive-bg-hover)', color: 'var(--dsw-alias-label-tertiary)', fontSize: '13px', lineHeight: 1 },
      emptyHint: { fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)' },
      detailHeading: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', padding: '2px 0', fontSize: '11px', fontWeight: 600, letterSpacing: 0, color: 'var(--dsw-alias-label-secondary)' },
      detailCount: { fontSize: '10px', fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-tertiary)' },
      materialTitle: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      materialTarget: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--dsw-alias-state-business-primary)', textDecoration: 'none' },
      materialNote: { fontSize: '10px', lineHeight: '14px', color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'normal' },
      sourceButton: { flexShrink: 0, padding: '0 5px', background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '999px', font: 'inherit', fontSize: '9px', lineHeight: '14px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer' },
      cellMaterialDot: { width: '4px', height: '4px', borderRadius: '1px', display: 'inline-block', background: 'var(--dsw-alias-state-business-primary)', transform: 'rotate(45deg)' },
      cellScheduleDot: { width: '4px', height: '4px', borderRadius: '50%', display: 'inline-block', background: 'transparent', border: '1px solid var(--dsw-alias-label-tertiary)', boxSizing: 'border-box' },
      recentRow: { display: 'flex', flexDirection: 'column', gap: '1px', padding: '4px 6px', borderRadius: '6px', background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l1)' },
      recentHead: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 },
      recentMeta: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)' },
      matrixWrap: { display: 'flex', flexDirection: 'column', gap: '8px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', paddingRight: 2 },
      matrixCounts: { display: 'flex', flexWrap: 'wrap', gap: '5px', fontSize: '10px', flexShrink: 0 },
      matrixCount: { display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0 6px', borderRadius: '999px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)' },
      matrixSwatch: { width: '8px', height: '8px', borderRadius: '2px', flexShrink: 0 },
      matrixPlot: { position: 'relative', width: '100%', height: '300px', borderRadius: '10px', border: '1px solid var(--dsw-alias-border-l1)', overflow: 'hidden', flexShrink: 0, background: 'var(--dsw-alias-bg-layer-1)' },
      matrixQuad: { position: 'absolute', width: '50%', height: '50%', pointerEvents: 'none' },
      matrixMidV: { position: 'absolute', left: '50%', top: 0, bottom: 0, borderLeft: '1px dashed var(--dsw-alias-border-l1)', pointerEvents: 'none', zIndex: 1 },
      matrixMidH: { position: 'absolute', top: '50%', left: 0, right: 0, borderTop: '1px dashed var(--dsw-alias-border-l1)', pointerEvents: 'none', zIndex: 1 },
      matrixDot: { position: 'absolute', width: '12px', height: '12px', padding: 0, borderRadius: '50%', border: '1px solid', transform: 'translate(-50%, 50%)', cursor: 'pointer', boxSizing: 'border-box', zIndex: 3 },
      matrixDotActive: { boxShadow: '0 0 0 2px var(--dsw-alias-label-primary)' },
      matrixAxisX: { position: 'absolute', right: '6px', bottom: '2px', fontSize: '9px', color: 'var(--dsw-alias-label-tertiary)', pointerEvents: 'none', zIndex: 2 },
      matrixAxisY: { position: 'absolute', left: '4px', top: '3px', fontSize: '9px', color: 'var(--dsw-alias-label-tertiary)', pointerEvents: 'none', zIndex: 2 },
      matrixHint: { fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)', flexShrink: 0 },
      matrixDetail: { display: 'flex', flexDirection: 'column', gap: '3px', padding: '8px', borderRadius: '10px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)', flexShrink: 0 },
      matrixDetailHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' },
      matrixDetailTitle: { fontSize: '12px', fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      matrixDetailRow: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)' },
      overlay: { position: 'absolute', inset: 0, background: 'rgba(15,23,42,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 20, padding: '10px' },
      sheet: { width: '100%', maxWidth: '520px', maxHeight: '100%', overflowY: 'auto', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-primary)', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '14px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' },
      sheetHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' },
      sheetTitle: { fontSize: '14px', fontWeight: 650 },
      field: { display: 'flex', flexDirection: 'column', gap: '4px' },
      fieldLabel: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' },
      input: { width: '100%', boxSizing: 'border-box', font: 'inherit', fontSize: '12px', padding: '5px 7px', borderRadius: '7px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit' },
      goalRow: { display: 'grid', gridTemplateColumns: '78px 1fr 52px 74px 24px', gap: '4px', alignItems: 'center' },
      goalHead: { display: 'grid', gridTemplateColumns: '78px 1fr 52px 74px 24px', gap: '4px', fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)' },
      danger: { border: 'none', background: 'transparent', color: TONE.error, cursor: 'pointer', fontSize: '14px', lineHeight: 1 },
      sheetActions: { display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '2px' },
      primary: { font: 'inherit', fontSize: '12px', padding: '5px 12px', borderRadius: '7px', border: '1px solid transparent', background: 'var(--dsw-alias-state-business-primary)', color: '#fff', cursor: 'pointer' },
      secondary: { font: 'inherit', fontSize: '12px', padding: '5px 12px', borderRadius: '7px', border: '1px solid var(--dsw-alias-border-l1)', background: 'transparent', color: 'inherit', cursor: 'pointer' },
      matrixQuadPill: { fontSize: '10px', padding: '0 6px', borderRadius: '999px', border: '1px solid var(--dsw-alias-border-l1)' },
      weekTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexShrink: 0, padding: '0 2px 4px' },
      weekRange: { fontSize: '12px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
      weekGrid: { display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', scrollbarGutter: 'stable', paddingRight: 2 },
      weekHead: { display: 'flex', alignItems: 'flex-end', flexShrink: 0, borderBottom: '1px solid var(--dsw-alias-border-l1)', paddingBottom: '3px' },
      weekGutterCell: { width: '32px', flexShrink: 0, fontSize: '9px', lineHeight: '12px', color: 'var(--dsw-alias-label-tertiary)', textAlign: 'right', paddingRight: '4px' },
      weekHeadDay: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px', padding: '1px 0', border: 0, borderBottom: '2px solid transparent', background: 'transparent', font: 'inherit', cursor: 'pointer', borderRadius: '6px 6px 0 0' },
      weekHeadToday: { background: 'var(--dsw-alias-state-business-tertiary)', borderBottomColor: 'var(--dsw-alias-state-business-primary)' },
      weekHeadName: { fontSize: '9px', lineHeight: '11px', color: 'var(--dsw-alias-label-tertiary)' },
      weekHeadHoliday: { fontSize: '8px', lineHeight: '10px', color: 'var(--dsw-alias-state-error-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' },
      weekHeadMonth: { fontSize: '9px', lineHeight: '10px', color: 'var(--dsw-alias-label-tertiary)' },
      weekHeadNum: { fontSize: '13px', lineHeight: '15px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-primary)' },
      weekNo: { fontSize: '11px', fontWeight: 600, color: 'var(--dsw-alias-state-business-primary)', whiteSpace: 'nowrap' },
      weekAllDay: { display: 'flex', alignItems: 'stretch', flexShrink: 0, gap: 0, paddingBottom: '2px', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      weekAllDayCell: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1px', padding: '0 1px' },
      weekAllDayChip: { fontSize: '9px', lineHeight: '13px', padding: '0 4px', borderRadius: '4px', background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l1)', color: 'var(--dsw-alias-label-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      weekCanvas: { position: 'relative', flexShrink: 0, marginTop: '2px' },
      weekHourLabel: { position: 'absolute', left: 0, width: '30px', paddingRight: '4px', textAlign: 'right', fontSize: '9px', lineHeight: '10px', color: 'var(--dsw-alias-label-tertiary)', fontVariantNumeric: 'tabular-nums', transform: 'translateY(-50%)' },
      weekLine: { position: 'absolute', left: '32px', right: 0, borderTop: '1px solid var(--dsw-alias-border-l1)', pointerEvents: 'none' },
      weekLineHalf: { position: 'absolute', left: '32px', right: 0, borderTop: '1px dashed var(--dsw-alias-border-l1)', opacity: 0.5, pointerEvents: 'none' },
      weekColumns: { position: 'absolute', left: '32px', right: 0, top: 0, bottom: 0, display: 'flex' },
      weekColumn: { position: 'relative', flex: '1 1 0', minWidth: 0, borderLeft: '1px solid var(--dsw-alias-border-l1)' },
      weekColumnToday: { background: 'var(--dsw-alias-state-business-tertiary)' },
      weekBlock: { position: 'absolute', display: 'flex', flexDirection: 'column', padding: '2px 4px', borderRadius: '6px', background: 'var(--dsw-alias-bg-layer-1)', border: '1px solid var(--dsw-alias-border-l1)', borderLeftWidth: '3px', borderLeftStyle: 'solid', overflow: 'hidden', boxSizing: 'border-box', lineHeight: 1.15 },
      weekBlockTitle: { fontSize: '10px', fontWeight: 600, whiteSpace: 'normal', overflow: 'hidden', color: 'var(--dsw-alias-label-primary)' },
      weekBlockTime: { fontSize: '8px', color: 'var(--dsw-alias-label-tertiary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', marginTop: '1px' },
      weekBlockPlace: { fontSize: '9px', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'normal', overflow: 'hidden' },
      yearTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexShrink: 0, padding: '0 2px 4px' },
      yearTitle: { fontSize: '15px', fontWeight: 700, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums' },
      yearCell: { display: 'flex', flexDirection: 'column', gap: '3px', padding: '4px 3px', borderRadius: '8px', border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)', font: 'inherit', cursor: 'pointer' },
      yearMonth: { fontSize: '10px', fontWeight: 600, textAlign: 'center', color: 'var(--dsw-alias-label-secondary)' },
      yearGrid: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '1px' },
      yearDot: { aspectRatio: '1 / 1', borderRadius: '1px', background: 'var(--dsw-alias-bg-layer-1)' },
      yearDotBusy: { background: 'var(--dsw-alias-state-business-primary)' },
      yearDotDim: { background: 'transparent' },
      detailBar: { display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 },
      detailBack: { padding: '1px 7px', background: 'transparent', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '6px', font: 'inherit', fontSize: '10px', lineHeight: '15px', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer' },
      detailDay: { fontSize: '14px', fontWeight: 700, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums' },
    };

    const LAYOUT_KEY = 'dsh-rails:floating-layout';
    const LEGACY_POSITION_KEY = 'dsh-rails:floating-position';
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
      for (const key of [LAYOUT_KEY, LEGACY_POSITION_KEY]) {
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

    function BookIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M12 6c-2.4-1.5-5.3-1.8-9-1v13c3.7-.8 6.6-.5 9 1 2.4-1.5 5.3-1.8 9-1V5c-3.7-.8-6.6-.5-9 1Z' }),
        h('path', { d: 'M12 6v13' }));
    }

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
        resource.state = state;
        for (const listener of resource.listeners) {
          try {
            listener(state);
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

    // ---- 农历 --------------------------------------------------------------
    // The browser already carries the Chinese lunisolar calendar inside ICU
    // (`zh-CN-u-ca-chinese`), so this needs no dependency and no lookup table.
    const LUNAR_MONTHS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '腊月'];
    const LUNAR_DAYS = [
      '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
      '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
      '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
    ];
    // Zoom animation for the month ↔ year switch. One shared keyframe layer,
    // injected once per page, so every view that wants it reuses the same CSS
    // instead of shipping a transition library.
    const RAILS_CSS = '@keyframes railsZoomIn{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}@keyframes railsFadeIn{from{opacity:0}to{opacity:1}}';
    function ensureRailsCss() {
      try {
        if (typeof document === 'undefined' || document.getElementById('rails-anim')) return;
        const sheet = document.createElement('style');
        sheet.id = 'rails-anim';
        sheet.textContent = RAILS_CSS;
        document.head.appendChild(sheet);
      } catch {}
    }
    ensureRailsCss();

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
        const offset = Math.floor(y * 0.2422 + SOLAR_TERM_C[i]) - Math.floor((y - 1) / 4);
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

    function Calendar({ tasks, materials = [], timetable = null, onDayClick, onDayOpen, range, selectedDay }) {
      const dated = tasks.filter((task) => typeof task.deadline === 'string' && task.deadline.length === 10);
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
      const [pickerOpen, setPickerOpen] = React.useState(false);
      const [pickerYear, setPickerYear] = React.useState(cursor.year);
      const pickerRef = React.useRef(null);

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
        setCursor((current) => {
          const at = new Date(current.year, current.month + delta, 1);
          return { year: at.getFullYear(), month: at.getMonth() };
        });
      };

      const byDay = React.useMemo(() => {
        const map = new Map();
        for (const task of dated) map.set(task.deadline, [...(map.get(task.deadline) ?? []), task]);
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
          const items = Array.isArray(day.items) ? day.items : [];
          if (items.length > 0) map.set(day.date, items);
        }
        return map;
      }, [timetable]);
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
        { style: styles.calendar, 'data-rails-calendar': '' },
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
                title: translate('pickerLabel'),
                'aria-label': `${translate('pickerLabel')}: ${monthName} ${cursor.year}`,
                'aria-haspopup': 'dialog',
                'aria-expanded': pickerOpen ? 'true' : 'false',
                'data-rails-month-trigger': '',
                onClick: () => {
                  setPickerYear(cursor.year);
                  setPickerOpen((open) => !open);
                },
              },
              h('span', { style: styles.calendarMonth }, monthName),
              h('span', { style: styles.calendarYear }, String(cursor.year)),
            ),
            headline === '' ? null : h('div', { style: styles.calendarLunar }, headline),
          ),
          h(
            'span',
            { style: styles.calendarNav },
            h(
              'button',
              { type: 'button', style: styles.navButton, title: translate('prevMonth'), 'aria-label': translate('prevMonth'), onClick: () => shift(-1) },
              '‹',
            ),
            h(
              'button',
              {
                type: 'button',
                style: styles.todayButton,
                title: translate('thisMonth'),
                onClick: () => {
                  const today = new Date();
                  setCursor({ year: today.getFullYear(), month: today.getMonth() });
                  if (typeof onDayClick === 'function') onDayClick(keyOf(today.getFullYear(), today.getMonth(), today.getDate()), false);
                },
              },
              translate('thisMonth'),
            ),
            h(
              'button',
              { type: 'button', style: styles.navButton, title: translate('nextMonth'), 'aria-label': translate('nextMonth'), onClick: () => shift(1) },
              '›',
            ),
          ),
        ),
        h(
          'div',
          { style: styles.grid, role: 'grid', 'aria-label': `${monthName} ${cursor.year}`, 'aria-colcount': '7' },
          h(
            'div',
            { role: 'row', style: styles.gridRow },
            Array.from({ length: 7 }, (_, i) => {
              const rest = i >= 5;
              const label = (translate('weekday') || '').split(',')[i] ?? '';
              return h(
                'div',
                { key: `wd-${i}`, role: 'columnheader', style: { ...styles.weekday, ...(rest ? styles.weekdayRest : null) }, 'data-rails-weekday': String(i) },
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
                'data-rails-day': cell.key,
                'data-rails-outside': cell.outside ? '' : undefined,
                'data-rails-picked': picked ? '' : undefined,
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
                        'data-rails-schedule-dot': item.kind,
                      }),
                    ),
                    cell.items.slice(0, 2).map((task) =>
                      h('span', {
                        key: task.slug,
                        style: { ...styles.cellDot, background: RAIL_TONE[task.line] ?? 'var(--dsw-alias-state-idle-primary)' },
                      }),
                    ),
                    cell.items.length > 2
                      ? h('span', { key: 'more', style: styles.cellMore, 'data-rails-more': String(cell.items.length - 2) }, `+${cell.items.length - 2}`)
                      : null,
                    cell.materials.length > 0
                      ? h('span', { key: 'materials', style: styles.cellMaterialDot, title: translate('materialDot'), 'data-rails-material-dot': '' })
                      : null,
                  )
                : null,
              );
            }),
          ),
          ),
        ),
        pickerOpen
          ? h(
              'div',
              {
                ref: pickerRef,
                role: 'dialog',
                'aria-label': translate('pickerLabel'),
                style: styles.monthPicker,
                'data-rails-month-picker': '',
                onKeyDown: (event) => {
                  if (event.key !== 'Escape') return;
                  event.preventDefault();
                  setPickerOpen(false);
                },
                onBlur: (event) => {
                  if (event.relatedTarget && pickerRef.current?.contains(event.relatedTarget)) return;
                  setPickerOpen(false);
                },
              },
              h(
                'div',
                { style: styles.pickerYearRow },
                h('button', { type: 'button', style: styles.navButton, 'aria-label': translate('prevYear'), onClick: () => setPickerYear((year) => year - 1) }, '‹'),
                h('span', { style: styles.pickerYear }, String(pickerYear)),
                h('button', { type: 'button', style: styles.navButton, 'aria-label': translate('nextYear'), onClick: () => setPickerYear((year) => year + 1) }, '›'),
              ),
              h(
                'div',
                { style: styles.pickerGrid },
                monthList.map((label, month) =>
                  h(
                    'button',
                    {
                      key: month,
                      type: 'button',
                      style: {
                        ...styles.pickerMonth,
                        ...(month === cursor.month && pickerYear === cursor.year ? styles.pickerMonthActive : null),
                      },
                      'aria-pressed': month === cursor.month && pickerYear === cursor.year ? 'true' : 'false',
                      'data-rails-picker-month': String(month),
                      onClick: () => {
                        const lastDay = new Date(pickerYear, month + 1, 0).getDate();
                        const anchor = typeof focusedDay === 'string' ? Number(focusedDay.slice(8, 10)) : 1;
                        const next = `${pickerYear}-${String(month + 1).padStart(2, '0')}-${String(Math.min(anchor, lastDay)).padStart(2, '0')}`;
                        setCursor({ year: pickerYear, month });
                        setFocusedDay(next);
                        setPickerOpen(false);
                        pendingFocus.current = next;
                      },
                    },
                    label,
                  ),
                ),
              ),
            )
          : null,
        h(
          'div',
          { style: styles.calendarHint, 'data-rails-calendar-hint': '' },
          h('span', null, translate('calendarClickHint')),
          h('span', { style: styles.hintKey }, 'Shift'),
          h('span', null, translate('calendarHint')),
        ),
      );
    }

    function SourceButton({ sourceSession, onOpenSource }) {
      if (typeof sourceSession !== 'string' || sourceSession.length === 0) return null;
      const available = typeof sessionService?.open === 'function' && typeof onOpenSource === 'function';
      return h(
        'button',
        {
          type: 'button',
          style: { ...styles.sourceButton, opacity: available ? 1 : 0.55, cursor: available ? 'pointer' : 'default' },
          disabled: !available,
          title: available ? translate('sourceTitle') : translate('sourceUnavailable'),
          'aria-label': translate('sourceTitle'),
          'data-rails-source': '',
          onClick: available ? () => onOpenSource(sourceSession) : undefined,
        },
        translate('source'),
      );
    }

    function TaskAgendaRow({ task, onOpenSource }) {
      return h(
        'div',
        {
          style: { ...styles.recentRow, borderLeft: `2px solid ${RAIL_TONE[task.line] ?? 'var(--dsw-alias-border-l2)'}` },
          'data-rails-range-row': task.slug,
        },
        h(
          'span',
          { style: styles.recentHead },
          h('span', { style: { ...styles.itemTitle, flex: '1 1 auto', fontWeight: 500 }, title: task.description }, task.description),
          h(SourceButton, { sourceSession: task.sourceSession, onOpenSource }),
        ),
        h(
          'span',
          { style: styles.recentMeta },
          h(
            'span',
            { style: { display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 } },
            h(
              'span',
              {
                style: {
                  ...styles.railPill,
                  color: RAIL_TONE[task.line] ?? 'var(--dsw-alias-label-tertiary)',
                  borderColor: RAIL_TONE[task.line] ?? 'var(--dsw-alias-border-l2)',
                },
              },
              task.line ? `${task.line}·${RAIL_LABEL[task.line] ?? ''}` : '—',
            ),
            h('span', null, translate(task.status)),
          ),
          h(
            'span',
            {
              style: {
                ...styles.dueText,
                color: (task.daysLeft ?? 0) < 0 ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-tertiary)',
              },
            },
            relativeDue(task.daysLeft),
          ),
        ),
      );
    }

    function MaterialRow({ material, onOpenSource }) {
      const external = /^https?:\/\//i.test(material.target);
      return h(
        'div',
        { style: styles.recentRow, 'data-rails-material-row': `${material.date}/${material.id}` },
        h(
          'span',
          { style: styles.recentHead },
          h('span', { style: styles.materialTitle, title: material.title }, material.title),
          h(SourceButton, { sourceSession: material.sourceSession, onOpenSource }),
        ),
        h(
          'span',
          { style: styles.recentMeta },
          external
            ? h('a', { href: material.target, target: '_blank', rel: 'noreferrer', style: styles.materialTarget, title: material.target }, material.target)
            : h('span', { style: { ...styles.materialTarget, color: 'inherit', fontFamily: 'var(--dsw-alias-font-mono, ui-monospace, monospace)' }, title: material.target }, material.target),
          material.slug ? h('span', { style: styles.slug }, material.slug) : null,
        ),
        material.note ? h('span', { style: styles.materialNote }, material.note) : null,
      );
    }

    function DateDetails({ tasks, materials, singleDay, onOpenSource }) {
      return h(
        'div',
        { style: styles.body, 'data-rails-date-details': '' },
        h(
          'section',
          { style: styles.detailSection, 'data-rails-date-tasks': '' },
          h('div', { style: styles.detailHeading }, h('span', null, translate('tasksLabel')), h('span', { style: styles.detailCount }, String(tasks.length))),
          tasks.length === 0
            ? h(
                'div',
                { style: styles.emptyState, 'data-rails-agenda-empty': '' },
                h('span', { style: styles.emptyGlyph }, '✓'),
                h('span', null, singleDay ? translate('dayEmpty') : translate('rangeEmpty')),
                singleDay ? h('span', { style: styles.emptyHint }, translate('dayEmptyHint')) : null,
              )
            : tasks.slice().sort((a, b) => String(a.deadline).localeCompare(String(b.deadline))).map((task) => h(TaskAgendaRow, { key: task.slug, task, onOpenSource })),
        ),
        h(
          'section',
          { style: styles.detailSection, 'data-rails-date-materials': '' },
          h('div', { style: styles.detailHeading }, h('span', null, translate('materialsLabel')), h('span', { style: styles.detailCount }, String(materials.length))),
          materials.length === 0
            ? h('div', { style: styles.note, 'data-rails-materials-empty': '' }, translate('materialsEmpty'))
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
    const KIND_TONE = {
      course: 'var(--dsw-alias-state-business-primary)',
      meeting: 'var(--dsw-alias-state-idle-primary)',
      exam: 'var(--dsw-alias-state-error-primary)',
      event: 'var(--dsw-alias-state-done-primary)',
      block: 'var(--dsw-alias-label-tertiary)',
    };

    // Courses get their own accent, picked by a hash of the title, so the same
    // class keeps one colour all term and two different classes never share one.
    // Only host theme tokens are used, so light, dark and custom themes all work.
    const COURSE_PALETTE = [
      'var(--dsw-alias-state-business-primary)',
      'var(--dsw-alias-state-done-primary)',
      'var(--dsw-alias-state-idle-primary)',
      'var(--dsw-alias-state-success-primary)',
      'var(--dsw-alias-state-error-primary)',
    ];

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
      const start = new Date(y, m - 1, d);
      start.setHours(0, 0, 0, 0);
      const at = new Date(`${key}T00:00:00`);
      at.setHours(0, 0, 0, 0);
      return Math.floor((at.getTime() - start.getTime()) / (7 * 86400000)) + 1;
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

    function WeekView({ anchor, timetable, tasks, onDayClick, onShiftWeek }) {
      const keys = weekOf(anchor);
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${padTwo(now.getMonth() + 1)}-${padTwo(now.getDate())}`;
      const holidays = holidayMapOf(timetable);
      const days = weekScheduleDays(timetable, keys, holidays);
      const dueByDay = new Map();
      for (const task of tasks) {
        if (typeof task.deadline !== 'string' || task.deadline.length !== 10) continue;
        dueByDay.set(task.deadline, [...(dueByDay.get(task.deadline) ?? []), task]);
      }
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
        { style: styles.weekGrid, 'data-rails-week': '', role: 'grid', 'aria-label': translate('weekGridLabel') },
        h(
          'div',
          { style: styles.weekTop },
          h(
            'span',
            { style: { display: 'flex', alignItems: 'baseline', gap: '6px', minWidth: 0, overflow: 'hidden' } },
            weekNo !== undefined && weekNo >= 1
              ? h('span', { style: styles.weekNo, 'data-rails-week-no': String(weekNo) }, translate('weekOfTerm').replace('{n}', String(weekNo)))
              : null,
            h('span', { style: styles.weekRange, 'data-rails-week-range': '' }, translate('weekRange').replace('{from}', head).replace('{to}', tail)),
          ),
          h(
            'span',
            { style: { display: 'flex', alignItems: 'center', gap: '2px' } },
            h('button', { type: 'button', style: styles.navButton, title: translate('prevWeek'), 'aria-label': translate('prevWeek'), 'data-rails-week-nav': 'prev', onClick: () => onShiftWeek(-1) }, '‹'),
            h('button', { type: 'button', style: styles.todayButton, title: translate('thisWeek'), onClick: () => onDayClick(todayKey || head, false) }, translate('thisWeek')),
            h('button', { type: 'button', style: styles.navButton, title: translate('nextWeek'), 'aria-label': translate('nextWeek'), 'data-rails-week-nav': 'next', onClick: () => onShiftWeek(1) }, '›'),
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
                'data-rails-week-day': key,
                onClick: () => onDayClick(key, false),
              },
              h('span', { style: styles.weekHeadName }, weekdays[index] ?? ''),
              holidays.get(key)?.rest === true
                ? h('span', { style: styles.weekHeadHoliday, 'data-rails-week-holiday': holidays.get(key).name }, holidays.get(key).name)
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
          { style: styles.weekAllDay, role: 'row', 'data-rails-week-allday': '' },
          h('span', { style: styles.weekGutterCell, role: 'rowheader' }, translate('weekAllDay')),
          keys.map((key) =>
            h(
              'div',
              { key, style: styles.weekAllDayCell, role: 'gridcell' },
              [
                ...(days.get(key) ?? [])
                  .filter((item) => item.allDay === true)
                  .map((item) =>
                    h('span', { key: `a-${item.id}`, style: styles.weekAllDayChip, title: item.title, 'data-rails-week-allday-item': item.title }, item.title),
                  ),
                ...(dueByDay.get(key) ?? []).map((task) =>
                  h(
                    'span',
                    {
                      key: `t-${task.slug}`,
                      style: { ...styles.weekAllDayChip, borderColor: RAIL_TONE[task.line] ?? 'var(--dsw-alias-border-l1)' },
                      title: `${task.description} · ${task.slug}`,
                      'data-rails-week-due': task.slug,
                    },
                    `${task.line ?? '·'} ${task.description}`,
                  ),
                ),
              ],
            ),
          ),
        ),
        hasAny ? null : h('div', { style: styles.note, 'data-rails-week-empty': '' }, translate('weekNoClass')),
        h(
          'div',
          { style: { ...styles.weekCanvas, height: `${canvasHeight}px` }, role: 'row', 'data-rails-week-canvas': `${fromHour}-${toHour}` },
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
              { key: `label-${hour}`, style: { ...styles.weekHourLabel, top: `${(hour - fromHour) * HOUR_HEIGHT}px` }, 'data-rails-week-hour': `${padTwo(hour)}:00` },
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
                  'data-rails-week-col': key,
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
                      'data-rails-week-block': item.title,
                      'data-rails-week-block-day': key,
                      'data-rails-week-start': clock(item.startMin),
                      'data-rails-week-end': clock(item.endMin),
                      'data-rails-week-duration': String(item.endMin - item.startMin),
                    },
                    h('span', { style: styles.weekBlockTitle }, item.title),
                    item.place && height >= 30 ? h('span', { style: styles.weekBlockPlace }, `@${item.place}`) : null,
                    height >= 52 ? h('span', { style: styles.weekBlockTime }, `${clock(item.startMin)}-${clock(item.endMin)}`) : null,
                  );
                }),
              ),
            ),
          ),
        ),
      );
    }


    // ---- Eisenhower matrix -------------------------------------------------
    const QUADRANT_ORDER = ['q1', 'q2', 'q3', 'q4'];
    const QUADRANT = {
      q1: { color: 'var(--dsw-alias-state-error-primary)', label: 'matrixQ1', hint: 'matrixQ1Hint' },
      q2: { color: 'var(--dsw-alias-state-business-primary)', label: 'matrixQ2', hint: 'matrixQ2Hint' },
      q3: { color: 'var(--dsw-alias-state-warning-primary, var(--dsw-alias-state-done-primary))', label: 'matrixQ3', hint: 'matrixQ3Hint' },
      q4: { color: 'var(--dsw-alias-label-tertiary)', label: 'matrixQ4', hint: 'matrixQ4Hint' },
    };
    const DEFAULT_SPLIT = { urgentAt: 50, importantAt: 50 };
    const clampScore = (n) => Math.max(2, Math.min(98, n));

    function splitOf(scoring) {
      const urgentAt = Number(scoring?.urgentAt);
      const importantAt = Number(scoring?.importantAt);
      return {
        urgentAt: Number.isFinite(urgentAt) ? Math.max(5, Math.min(95, urgentAt)) : DEFAULT_SPLIT.urgentAt,
        importantAt: Number.isFinite(importantAt) ? Math.max(5, Math.min(95, importantAt)) : DEFAULT_SPLIT.importantAt,
      };
    }

    /**
     * Every active task gets an (urgency, importance) pair in 0–100. A task from
     * an older ledger has no scores, so it is placed from what it does have:
     * urgency from the deadline, importance from the rail. Explicit scores win.
     */
    function scoresFor(task) {
      let u = typeof task.urgency === 'number' ? task.urgency : typeof task.urgencyAuto === 'number' ? task.urgencyAuto : undefined;
      let i = typeof task.importance === 'number' ? task.importance : undefined;
      if (u === undefined) {
        const d = task.daysLeft;
        u = typeof d !== 'number' ? 25 : d < 0 ? 95 : d <= 2 ? 90 : d <= 7 ? 62 : 22;
      }
      if (i === undefined) i = typeof task.importanceAuto === 'number' ? task.importanceAuto : task.line === 'A' ? 85 : task.line === 'B' ? 72 : task.line === 'C' ? 58 : task.line === 'D' ? 28 : 50;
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

    function MatrixView({ tasks, onAccept, pending, scoring }) {
      const split = splitOf(scoring);
      const [selected, setSelected] = React.useState(null);
      // A finished task (review = done, awaiting signoff) is no longer outstanding
      // work: its dot leaves the matrix instead of sitting in a quadrant forever.
      const visible = tasks.filter((task) => task.status !== 'review');
      const plotted = visible.map((task) => {
        const { u, i } = scoresFor(task);
        const jitter = hashJitter(task.slug);
        return { task, u, i, q: quadrantOf(u, i, split), x: clampScore(u + jitter.dx), y: clampScore(i + jitter.dy) };
      });
      const counts = { q1: 0, q2: 0, q3: 0, q4: 0 };
      for (const item of plotted) counts[item.q] += 1;
      const picked = plotted.find((item) => item.task.slug === selected) ?? null;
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
        { style: styles.matrixWrap, 'data-rails-matrix': '' },
        h(
          'div',
          { style: styles.matrixCounts },
          QUADRANT_ORDER.map((q) =>
            h(
              'span',
              { key: q, style: styles.matrixCount, 'data-rails-matrix-count': q },
              h('span', { style: { ...styles.matrixSwatch, background: QUADRANT[q].color } }),
              `${translate(QUADRANT[q].label)} ${counts[q]}`,
            ),
          ),
        ),
        plotted.length === 0
          ? h('div', { style: styles.note, 'data-rails-matrix-empty': '' }, translate('matrixEmpty'))
          : h(
              'div',
              { style: styles.matrixPlot, 'data-rails-matrix-plot': '' },
              QUADRANT_ORDER.map((q) => h('div', { key: q, style: { ...styles.matrixQuad, ...boxStyle(q) } })),
              h('div', { style: { ...styles.matrixMidV, left: `${split.urgentAt}%` } }),
              h('div', { style: { ...styles.matrixMidH, bottom: `${split.importantAt}%` } }),
              h('span', { style: styles.matrixAxisX }, translate('matrixAxisX')),
              h('span', { style: styles.matrixAxisY }, translate('matrixAxisY')),
              plotted.map((item) =>
                h('button', {
                  key: item.task.slug,
                  type: 'button',
                  title: `${item.task.description} · ${translate(QUADRANT[item.q].label)} · ${translate(QUADRANT[item.q].hint)}`,
                  'data-rails-matrix-dot': item.task.slug,
                  'data-rails-quadrant': item.q,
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
              'div',
              { style: styles.matrixDetail, 'data-rails-matrix-detail': picked.task.slug },
              h(
                'div',
                { style: styles.matrixDetailHead },
                h('span', { style: styles.matrixDetailTitle, title: picked.task.description }, picked.task.description),
                h(
                  'span',
                  { style: { ...styles.matrixQuadPill, color: QUADRANT[picked.q].color, borderColor: QUADRANT[picked.q].color } },
                  `${translate(QUADRANT[picked.q].label)} · ${translate(QUADRANT[picked.q].hint)}`,
                ),
              ),
              h(
                'div',
                { style: styles.matrixDetailRow },
                h('span', { style: styles.slug }, picked.task.slug),
                h('span', null, translate(picked.task.status)),
                h('span', null, translate('matrixScore').replace('{u}', String(Math.round(picked.u))).replace('{i}', String(Math.round(picked.i)))),
                picked.task.deadline === undefined
                  ? null
                  : h('span', { style: { color: (picked.task.daysLeft ?? 0) < 0 ? 'var(--dsw-alias-state-error-primary)' : 'inherit' } }, relativeDue(picked.task.daysLeft)),
                typeof picked.task.effortHuman === 'number'
                  ? h(
                      'span',
                      { style: { color: picked.task.overdue ? 'var(--dsw-alias-state-error-primary)' : 'inherit' } },
                      picked.task.overdue
                        ? translate('matrixOverdue')
                        : translate('matrixEffort')
                            .replace('{h}', String(picked.task.effortHuman))
                            .replace('{a}', picked.task.aiDoable === false ? '—' : String(picked.task.effortAi ?? '?')),
                    )
                  : null,
                typeof picked.task.importanceWhy === 'string'
                  ? h('span', { style: { opacity: 0.8 } }, `${translate('matrixWhy')}: ${picked.task.importanceWhy}`)
                  : null,
              ),
              picked.task.status === 'review' && typeof onAccept === 'function'
                ? h(
                    'button',
                    { type: 'button', style: { ...styles.accept, alignSelf: 'flex-start', color: TONE.accept, opacity: pending === true ? 0.6 : 1 }, disabled: pending === true, onClick: () => onAccept(picked.task.slug) },
                    pending === true ? translate('accepting') : translate('accept'),
                  )
                : null,
            ),
      );
    }

    function Section({ status, tasks, onAccept, pending, collapsed, onToggle, headerRef }) {
      if (tasks.length === 0) return null;
      const tone = TONE[status] ?? TONE.todo;
      return h(
        'div',
        { 'data-rails-section': status },
        h(
          'button',
          {
            type: 'button',
            ref: headerRef,
            'data-rails-section-header': status,
            'aria-expanded': collapsed === true ? 'false' : 'true',
            'aria-controls': `rails-list-${status}`,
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
              { id: `rails-list-${status}`, style: styles.list },
              tasks.map((task) =>
                h(
                  'li',
                  {
                    key: task.slug,
                    style: { ...styles.item, borderLeft: `2px solid ${tone}` },
                    title: `${task.description} · ${task.slug}`,
                  },
                  h('span', { style: styles.itemTitle }, task.description),
                  h(
                    'span',
                    { style: styles.itemMeta },
                    h('span', { style: styles.slug }, task.slug),
                    status === 'review' && typeof onAccept === 'function'
                      ? h(
                          'button',
                          {
                            type: 'button',
                            style: { ...styles.accept, color: TONE.accept, opacity: pending === true ? 0.6 : 1 },
                            disabled: pending === true,
                            onClick: () => onAccept(task.slug),
                          },
                          pending === true ? translate('accepting') : translate('accept'),
                        )
                      : null,
                  ),
                ),
              ),
            ),
      );
    }

    // The profile is the owner's policy: goals weight importance; about and
    // creed shape how the agent talks. Editing it here is the only in-panel
    // write path, and it goes through the same /rails/profile handler the tool uses.
    function SettingsView({ onClose, onSaved }) {
      const [loading, setLoading] = React.useState(true);
      const [error, setError] = React.useState(null);
      const [about, setAbout] = React.useState('');
      const [creed, setCreed] = React.useState('');
      const [goals, setGoals] = React.useState([]);
      const [scoring, setScoring] = React.useState({});
      const [saving, setSaving] = React.useState(false);

      React.useEffect(() => {
        let alive = true;
        fetch('/rails/profile', { headers: { accept: 'application/json' } })
          .then((response) => response.json())
          .then((data) => {
            if (!alive) return;
            if (data?.ok === false && data.kind === 'error') throw new Error(data.message || 'error');
            setAbout(typeof data?.about === 'string' ? data.about : '');
            setCreed(Array.isArray(data?.creed) ? data.creed.join('\n') : '');
            setGoals(Array.isArray(data?.goals) ? data.goals : []);
            setScoring(data?.scoring && typeof data.scoring === 'object' ? data.scoring : {});
            setLoading(false);
          })
          .catch((reason) => {
            if (!alive) return;
            setError(String(reason?.message || reason));
            setLoading(false);
          });
        return () => { alive = false; };
      }, []);

      const updateGoal = (index, patch) =>
        setGoals((rows) => rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
      const addGoal = () => setGoals((rows) => [...rows, { id: '', title: '', weight: 50, horizon: '' }]);
      const removeGoal = (index) => setGoals((rows) => rows.filter((_, at) => at !== index));

      async function save() {
        setSaving(true);
        setError(null);
        try {
          const response = await fetch('/rails/profile', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({
              about,
              creed: creed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
              scoring,
              goals: goals.map((goal) => ({
                id: String(goal.id ?? '').trim(),
                title: String(goal.title ?? '').trim(),
                weight: Number(goal.weight),
                horizon: String(goal.horizon ?? '').trim(),
              })),
            }),
          });
          const data = await response.json();
          if (data?.ok !== true) throw new Error(data?.message || 'save failed');
          if (typeof onSaved === 'function') onSaved();
          onClose();
        } catch (reason) {
          setError(String(reason?.message || reason));
        } finally {
          setSaving(false);
        }
      }

      return h(
        'div',
        { style: styles.overlay, 'data-rails-settings': '' },
        h(
          'div',
          { style: styles.sheet, role: 'dialog', 'aria-modal': 'true', 'aria-label': translate('profileTitle') },
          h(
            'div',
            { style: styles.sheetHead },
            h('span', { style: styles.sheetTitle }, translate('profileTitle')),
            h('button', { type: 'button', style: styles.secondary, onClick: onClose }, translate('profileCancel')),
          ),
          error !== null
            ? h('div', { style: { ...styles.note, color: TONE.error }, 'data-rails-settings-error': '' }, `${translate('profileSaveFailed')}: ${error}`)
            : null,
          loading
            ? h('div', { style: styles.note }, translate('loading'))
            : h(
                React.Fragment,
                null,
                h(
                  'label',
                  { style: styles.field },
                  h('span', { style: styles.fieldLabel }, translate('profileAbout')),
                  h('textarea', {
                    style: { ...styles.input, minHeight: '58px', resize: 'vertical' },
                    value: about,
                    'data-rails-profile-about': '',
                    onChange: (event) => setAbout(event.target.value),
                  }),
                ),
                h(
                  'div',
                  { style: styles.field },
                  h('span', { style: styles.fieldLabel }, translate('profileGoals')),
                  goals.length
                    ? h(
                        'div',
                        { style: styles.goalHead },
                        h('span', null, translate('profileGoalId')),
                        h('span', null, translate('profileGoalTitle')),
                        h('span', null, translate('profileGoalWeight')),
                        h('span', null, translate('profileGoalHorizon')),
                        h('span'),
                      )
                    : null,
                  goals.map((goal, index) =>
                    h(
                      'div',
                      { key: index, style: styles.goalRow, 'data-rails-profile-goal': String(index) },
                      h('input', { style: styles.input, value: goal.id ?? '', placeholder: 'g-career', 'data-rails-goal-id': String(index), onChange: (event) => updateGoal(index, { id: event.target.value }) }),
                      h('input', { style: styles.input, value: goal.title ?? '', 'data-rails-goal-title': String(index), onChange: (event) => updateGoal(index, { title: event.target.value }) }),
                      h('input', { style: styles.input, type: 'number', min: 0, max: 100, value: goal.weight ?? 50, 'data-rails-goal-weight': String(index), onChange: (event) => updateGoal(index, { weight: event.target.value }) }),
                      h('input', { style: styles.input, value: goal.horizon ?? '', placeholder: '6 months', 'data-rails-goal-horizon': String(index), onChange: (event) => updateGoal(index, { horizon: event.target.value }) }),
                      h('button', { type: 'button', style: styles.danger, title: translate('profileRemove'), 'data-rails-goal-remove': String(index), onClick: () => removeGoal(index) }, '×'),
                    ),
                  ),
                  h('button', { type: 'button', style: { ...styles.secondary, alignSelf: 'flex-start' }, 'data-rails-goal-add': '', onClick: addGoal }, translate('profileAddGoal')),
                ),
                h(
                  'div',
                  { style: styles.field },
                  h('span', { style: styles.fieldLabel }, translate('profileScoring')),
                  h(
                    'div',
                    { style: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' } },
                    [
                      ['goalFactor', 'scoreGoalFactor'],
                      ['leverageMax', 'scoreLeverageMax'],
                      ['unlinked', 'scoreUnlinked'],
                      ['urgentAt', 'scoreUrgentAt'],
                      ['importantAt', 'scoreImportantAt'],
                      ['focusHoursPerDay', 'scoreFocusHours'],
                    ].map(([key, label]) =>
                      h(
                        'label',
                        { key, style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
                        h('span', { style: styles.fieldLabel }, translate(label)),
                        h('input', {
                          style: styles.input,
                          type: 'number',
                          step: '0.05',
                          value: scoring[key] ?? '',
                          'data-rails-score': key,
                          onChange: (event) => setScoring((rows) => ({ ...rows, [key]: event.target.value })),
                        }),
                      ),
                    ),
                  ),
                ),
                h(
                  'label',
                  { style: styles.field },
                  h('span', { style: styles.fieldLabel }, translate('profileCreed')),
                  h('textarea', {
                    style: { ...styles.input, minHeight: '90px', resize: 'vertical' },
                    value: creed,
                    'data-rails-profile-creed': '',
                    onChange: (event) => setCreed(event.target.value),
                  }),
                ),
                h(
                  'div',
                  { style: styles.sheetActions },
                  h('button', { type: 'button', style: styles.secondary, onClick: onClose }, translate('profileCancel')),
                  h('button', { type: 'button', style: { ...styles.primary, opacity: saving ? 0.6 : 1 }, disabled: saving, 'data-rails-profile-save': '', onClick: save }, saving ? translate('profileSaving') : translate('profileSave')),
                ),
              ),
        ),
      );
    }

    function Panel(props) {
      useLocaleRevision();
      const [pending, setPending] = React.useState({});
      const [collapsed, setCollapsed] = React.useState({});
      const [actionError, setActionError] = React.useState(null);
      const [view, setView] = React.useState('calendar');
      const [selectedDay, setSelectedDay] = React.useState(() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      });
      const [range, setRange] = React.useState(null);
      const [detailDay, setDetailDay] = React.useState(null);
      const [settingsOpen, setSettingsOpen] = React.useState(false);
      const bodyRef = React.useRef(null);
      const headerRefs = React.useRef({});
      const sessionId = typeof props?.sessionId === 'string' ? props.sessionId : undefined;
      const { state, refresh } = useLedger(sessionId);
      const data = state.phase === 'ready' ? state.data : null;
      const tasks = Array.isArray(data?.tasks) ? data.tasks : [];
      const materials = Array.isArray(data?.materials) ? data.materials : [];
      const timetable = data?.timetable ?? null;
      const counts = data?.counts ?? {};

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
        return tasks.filter((task) => {
          const key = task.deadline;
          if (typeof key !== 'string' || key.length !== 10) return false;
          return key >= from && key <= to;
        });
      }, [tasks, range, selectedDay]);

      const calendarMaterials = React.useMemo(() => {
        const from = range?.from ?? selectedDay;
        const to = range?.to ?? selectedDay;
        return materials.filter((material) => {
          const key = material.date;
          if (typeof key !== 'string' || key.length !== 10) return false;
          return key >= from && key <= to;
        });
      }, [materials, range, selectedDay]);

      const openSource = React.useCallback(async (sourceSession) => {
        setActionError(null);
        if (typeof sessionService?.open !== 'function') {
          setActionError(translate('sourceUnavailable'));
          return;
        }
        try {
          await sessionService.open(sourceSession);
        } catch {
          setActionError(translate('sourceFailed'));
        }
      }, []);

      const toggleSection = (status) => {
        setCollapsed((current) => ({ ...current, [status]: current[status] !== true }));
      };

      const jumpToSection = (status) => {
        const scroll = () => {
          const scroller = bodyRef.current;
          const header = headerRefs.current[status];
          if (!scroller || !header) return;
          scroller.scrollTop += header.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
        };
        setView('board');
        setCollapsed((current) => (current[status] === true ? { ...current, [status]: false } : current));
        if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(scroll);
        else scroll();
      };

      const accept = React.useCallback(
        async (slug) => {
          setActionError(null);
          setPending((current) => ({ ...current, [slug]: true }));
          try {
            const query = new URLSearchParams({ slug });
            if (sessionId) query.set('sessionId', sessionId);
            const response = await fetch(`${ROUTE.replace('projection', 'complete')}?${query.toString()}`, {
              headers: { accept: 'application/json' },
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok || body.ok !== true) throw new Error(body.message ?? `HTTP ${response.status}`);
            refresh();
          } catch (error) {
            setActionError(`${translate('acceptFailed')}: ${error?.message ?? error}`);
          } finally {
            setPending((current) => {
              const next = { ...current };
              delete next[slug];
              return next;
            });
          }
        },
        [sessionId, refresh],
      );

      const note = React.useMemo(() => {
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
      }, [state, data, tasks.length, materials.length]);

      return h(
        'div',
        { style: styles.shell, 'data-rails-panel': '' },
        settingsOpen
          ? h(SettingsView, { onClose: () => setSettingsOpen(false), onSaved: () => { if (typeof refresh === 'function') refresh(); } })
          : null,
        view === 'calendar' || data?.kind !== 'ready'
          ? null
          : h(
              'div',
              { style: styles.header },
              h(
                'div',
                { style: styles.counts },
                ORDER.filter((status) => (counts[status] ?? 0) > 0).map((status) =>
                  h(
                    'span',
                    {
                      key: status,
                      style: {
                        ...styles.chip,
                        color: TONE[status] ?? TONE.todo,
                        cursor: 'pointer',
                        font: 'inherit',
                        fontSize: '12px',
                      },
                      title: `${translate('jumpTo')} ${translate(status)}`,
                      'aria-label': `${translate('jumpTo')} ${translate(status)}`,
                      'data-rails-chip': status,
                      onClick: () => jumpToSection(status),
                    },
                    `${translate(status)} ${counts[status]}`,
                  ),
                ),
              ),
            ),
        state.phase === 'error' && data !== null
          ? h('div', { style: { ...styles.note, color: TONE.error }, 'data-rails-stale': '' }, translate('stale'))
          : null,
        data === null || data.kind !== 'ready'
          ? null
          : h(
              'div',
              { style: styles.tabs, role: 'tablist', 'data-rails-tabs': '' },
              h(
                'button',
                {
                  type: 'button',
                  role: 'tab',
                  'aria-selected': view === 'calendar' ? 'true' : 'false',
                  'data-rails-tab': 'calendar',
                  style: { ...styles.tab, ...(view === 'calendar' ? styles.tabActive : null) },
                  onClick: () => setView('calendar'),
                },
                translate('calendar'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  role: 'tab',
                  'aria-selected': view === 'week' ? 'true' : 'false',
                  'data-rails-tab': 'week',
                  style: { ...styles.tab, ...(view === 'week' ? styles.tabActive : null) },
                  onClick: () => setView('week'),
                },
                translate('tabWeek'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  role: 'tab',
                  'aria-selected': view === 'board' ? 'true' : 'false',
                  'data-rails-tab': 'board',
                  style: { ...styles.tab, ...(view === 'board' ? styles.tabActive : null) },
                  onClick: () => setView('board'),
                },
                translate('tabBoard'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  role: 'tab',
                  'aria-selected': view === 'matrix' ? 'true' : 'false',
                  'data-rails-tab': 'matrix',
                  style: { ...styles.tab, ...(view === 'matrix' ? styles.tabActive : null) },
                  onClick: () => setView('matrix'),
                },
                translate('tabMatrix'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  style: { ...styles.tab, marginLeft: 'auto' },
                  'data-rails-settings-open': '',
                  title: translate('profileTitle'),
                  onClick: () => setSettingsOpen(true),
                },
                `⚙ ${translate('settings')}`,
              ),
            ),
        data === null || data.kind !== 'ready' || view !== 'calendar'
          ? null
          : h(Calendar, { tasks, materials, timetable, onDayClick: pickDay, onDayOpen: openDay, range, selectedDay }),
        data === null || data.kind !== 'ready' || view !== 'calendar'
          ? null
          : h(
              'div',
              { style: styles.agendaHead, 'data-rails-range-bar': '' },
              h(
                'span',
                { style: styles.agendaTitle },
                h(
                  'span',
                  { style: styles.agendaDate },
                  range === null ? selectedDay : `${range.from} → ${range.to}`,
                  range === null
                    ? h('span', { key: 'rel', style: styles.agendaRel, 'data-rails-agenda-rel': '' }, relativeDayLabel(selectedDay))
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
              },
              note,
            )
          : view === 'matrix'
            ? h(MatrixView, { tasks, onAccept: accept, pending, scoring: data?.scoring })
            : view === 'week'
              ? h(WeekView, { anchor: selectedDay, timetable, tasks, onDayClick: pickDay, onShiftWeek: shiftWeek })
              : view === 'calendar'
                ? h(DateDetails, {
                      tasks: calendarTasks,
                      materials: calendarMaterials,
                      singleDay: range === null,
                      onOpenSource: openSource,
                    })
                  : view === 'day'
                    ? h(
                        'div',
                        { style: { display: 'flex', flexDirection: 'column', gap: '6px', flex: '1 1 auto', minHeight: 0 }, 'data-rails-day-page': '' },
                        h(
                          'div',
                          { style: styles.detailBar },
                          h('button', { type: 'button', style: styles.detailBack, onClick: closeDay, 'data-rails-day-back': '' }, `‹ ${translate('dayBack')}`),
                          h('span', { style: styles.detailDay }, detailDay ?? selectedDay),
                          h('span', { style: styles.agendaRel }, relativeDayLabel(detailDay ?? selectedDay)),
                        ),
                        h(DateDetails, {
                          tasks: tasks.filter((task) => task.deadline === (detailDay ?? selectedDay)),
                          materials: materials.filter((material) => material.date === (detailDay ?? selectedDay)),
                          singleDay: true,
                          onOpenSource: openSource,
                        }),
                      )
                    : h(
                        'div',
                        { ref: bodyRef, style: styles.body },
                        ORDER.map((status) =>
                          h(Section, {
                            key: status,
                            status,
                            tasks: tasks.filter((task) => task.status === status),
                            onAccept: accept,
                            pending,
                            collapsed: collapsed[status] === true,
                            onToggle: toggleSection,
                            headerRef: (node) => {
                              headerRefs.current[status] = node;
                            },
                          }),
                        ),
                      ),
        actionError === null ? null : h('div', { style: styles.note }, actionError),
        h(
          'div',
          { style: styles.footer },
          h('span', { style: styles.path, title: data?.root ?? '' }, data?.root ?? ''),
          h('button', { type: 'button', style: styles.action, onClick: refresh }, translate('refresh')),
        ),
      );
    }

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
        'data-rails-launcher': '',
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
        'data-rails-overlay': '',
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
        'data-rails-resize': '',
        onPointerDown: startResize,
        style: { position: 'absolute', right: 0, bottom: 0, width: 16, height: 16, display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', padding: 3, cursor: 'nwse-resize', touchAction: 'none', color: 'var(--dsw-alias-label-secondary)', opacity: 0.6 },
      }, h('svg', { width: 10, height: 10, viewBox: '0 0 10 10', 'aria-hidden': 'true' },
        h('path', { d: 'M9 1 1 9M9 5 5 9', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', fill: 'none' })))));
    }

    return {
      name: 'rails-panel',
      inject: ['slots'],
      apply(ctx) {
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
            'rails.locale',
          );
        });

        ctx.inject(['sessions'], (owner) => {
          const service = owner.get('sessions');
          if (service === undefined) return;
          owner.effect(() => {
            sessionService = service;
            return () => {
              if (sessionService === service) sessionService = null;
            };
          }, 'rails.sessions');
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
                icon: () => h(BookIcon),
                guide: [{ order: 100, title: () => translate('title'), description: () => translate('description') }],
              }),
            'rails.tab-type',
          );
        });

        ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register(
            {
              name: 'conversation.composer.dock',
              id: 'dsh-rails:launcher',
              order: 2,
            },
            ComposerLauncher,
          ),
        );

        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'dsh-rails:floating' },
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
      },
    };
  },
});
