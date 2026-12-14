/**
 * Task templates: the fixed structures that come up again and again (weekly
 * report, lab report, retrospective). A template only pre-fills a new task's
 * goal / subtasks / acceptance — it is not a stored entity, and it never writes
 * anything by itself; the create route applies it through the normal tools.
 */

const RAW = [
  {
    id: 'weekly-report',
    name: { en: 'Weekly report', zh: '周报' },
    line: 'main',
    goal: { en: 'Summarise this week: what moved, what stalled, what is next.', zh: '总结本周：推进了什么、卡在哪里、下周做什么。' },
    subtasks: {
      en: ['Collect this week’s results', 'Write the summary', 'List blockers and next steps'],
      zh: ['汇总本周结果', '写总结', '列出卡点与下周计划'],
    },
    acceptance: { en: 'The report is shared with everyone who needs it.', zh: '周报已发给需要的人。' },
  },
  {
    id: 'lab-report',
    name: { en: 'Lab report', zh: '实验报告' },
    line: 'graded',
    goal: { en: 'Write up the experiment: question, method, data, conclusion.', zh: '写实验报告：问题、方法、数据、结论。' },
    subtasks: {
      en: ['State the research question', 'Describe the method', 'Present the data', 'Write the conclusion'],
      zh: ['写清研究问题', '描述实验方法', '呈现数据', '写结论'],
    },
    acceptance: { en: 'The report meets the course’s required structure and is submitted.', zh: '报告符合课程要求的结构并已提交。' },
  },
  {
    id: 'retro',
    name: { en: 'Retrospective', zh: '复盘' },
    line: 'main',
    goal: { en: 'Look back on the work: what worked, what did not, what to change.', zh: '回看这次工作：什么有效、什么无效、下次改什么。' },
    subtasks: {
      en: ['List what went well', 'List what went badly', 'Pick one change for next time'],
      zh: ['列出做得好的', '列出做得差的', '选出下次的一个改进'],
    },
    acceptance: { en: 'The retrospective notes are filed and the one change is agreed.', zh: '复盘记录已归档，改进项已确认。' },
  },
];

const langOf = (lang) => (String(lang).toLowerCase() === 'zh' ? 'zh' : 'en');

/** The catalogue for a language, with the section content the panel can pre-fill. */
export function listTemplates(lang) {
  const l = langOf(lang);
  return RAW.map((t) => ({
    id: t.id,
    name: t.name[l] || t.name.en,
    line: t.line,
    goal: t.goal[l] || t.goal.en,
    subtasks: t.subtasks[l] || t.subtasks.en,
    acceptance: t.acceptance[l] || t.acceptance.en,
  }));
}

/** One template by id, or null. */
export function getTemplate(id, lang) {
  const l = langOf(lang);
  const t = RAW.find((item) => item.id === String(id ?? ''));
  if (!t) return null;
  return {
    id: t.id,
    name: t.name[l] || t.name.en,
    line: t.line,
    goal: t.goal[l] || t.goal.en,
    subtasks: t.subtasks[l] || t.subtasks.en,
    acceptance: t.acceptance[l] || t.acceptance.en,
  };
}
