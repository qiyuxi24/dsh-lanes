/**
 * Chinese public-holiday calendar (State Council arrangement), used to skip
 * classes on rest days and to label holidays in the panel.
 *
 * Data source: https://timor.tech/api/holiday (public JSON API). Update by
 * adding the new year's keys; `rest: false` marks a make-up workday (调休补班).
 */
export const HOLIDAYS = {
  '2026-01-01': { name: '元旦', rest: true, wage: 3 },
  '2026-01-02': { name: '元旦', rest: true, wage: 2 },
  '2026-01-03': { name: '元旦', rest: true, wage: 2 },
  '2026-01-04': { name: '元旦后补班', rest: false, wage: 1 },
  '2026-02-14': { name: '春节前补班', rest: false, wage: 1 },
  '2026-02-15': { name: '春节', rest: true, wage: 2 },
  '2026-02-16': { name: '除夕', rest: true, wage: 3 },
  '2026-02-17': { name: '初一', rest: true, wage: 3 },
  '2026-02-18': { name: '初二', rest: true, wage: 3 },
  '2026-02-19': { name: '初三', rest: true, wage: 3 },
  '2026-02-20': { name: '初四', rest: true, wage: 2 },
  '2026-02-21': { name: '初五', rest: true, wage: 2 },
  '2026-02-22': { name: '初六', rest: true, wage: 2 },
  '2026-02-23': { name: '初七', rest: true, wage: 2 },
  '2026-02-28': { name: '春节后补班', rest: false, wage: 1 },
  '2026-04-04': { name: '清明节', rest: true, wage: 2 },
  '2026-04-05': { name: '清明节', rest: true, wage: 3 },
  '2026-04-06': { name: '清明节', rest: true, wage: 2 },
  '2026-05-01': { name: '劳动节', rest: true, wage: 3 },
  '2026-05-02': { name: '劳动节', rest: true, wage: 3 },
  '2026-05-03': { name: '劳动节', rest: true, wage: 2 },
  '2026-05-04': { name: '劳动节', rest: true, wage: 2 },
  '2026-05-05': { name: '劳动节', rest: true, wage: 2 },
  '2026-05-09': { name: '劳动节后补班', rest: false, wage: 1 },
  '2026-06-19': { name: '端午节', rest: true, wage: 3 },
  '2026-06-20': { name: '端午节', rest: true, wage: 2 },
  '2026-06-21': { name: '端午节', rest: true, wage: 2 },
  '2026-09-20': { name: '国庆节前补班', rest: false, wage: 1 },
  '2026-09-25': { name: '中秋节', rest: true, wage: 3 },
  '2026-09-26': { name: '中秋节', rest: true, wage: 2 },
  '2026-09-27': { name: '中秋节', rest: true, wage: 2 },
  '2026-10-01': { name: '国庆节', rest: true, wage: 3 },
  '2026-10-02': { name: '国庆节', rest: true, wage: 3 },
  '2026-10-03': { name: '国庆节', rest: true, wage: 3 },
  '2026-10-04': { name: '国庆节', rest: true, wage: 2 },
  '2026-10-05': { name: '国庆节', rest: true, wage: 2 },
  '2026-10-06': { name: '国庆节', rest: true, wage: 2 },
  '2026-10-07': { name: '国庆节', rest: true, wage: 2 },
  '2026-10-10': { name: '国庆节后补班', rest: false, wage: 1 },
  '2027-01-01': { name: '元旦', rest: true, wage: 3 },
  '2027-01-02': { name: '元旦', rest: true, wage: 2 },
  '2027-01-03': { name: '元旦', rest: true, wage: 2 },
  '2027-01-31': { name: '春节前补班', rest: false, wage: 1 },
  '2027-02-05': { name: '除夕', rest: true, wage: 3 },
  '2027-02-06': { name: '初一', rest: true, wage: 3 },
  '2027-02-07': { name: '初二', rest: true, wage: 3 },
  '2027-02-08': { name: '初三', rest: true, wage: 3 },
  '2027-02-09': { name: '初四', rest: true, wage: 2 },
  '2027-02-10': { name: '初五', rest: true, wage: 2 },
  '2027-02-11': { name: '初六', rest: true, wage: 2 },
  '2027-02-12': { name: '初七', rest: true, wage: 2 },
  '2027-02-13': { name: '初八', rest: true, wage: 2 },
  '2027-02-14': { name: '春节后补班', rest: false, wage: 1 },
  '2027-04-03': { name: '清明节', rest: true, wage: 2 },
  '2027-04-04': { name: '清明节', rest: true, wage: 2 },
  '2027-04-05': { name: '清明节', rest: true, wage: 3 },
  '2027-05-01': { name: '劳动节', rest: true, wage: 3 },
  '2027-05-02': { name: '劳动节', rest: true, wage: 3 },
  '2027-05-03': { name: '劳动节', rest: true, wage: 2 },
  '2027-05-04': { name: '劳动节', rest: true, wage: 2 },
  '2027-05-05': { name: '劳动节', rest: true, wage: 2 },
  '2027-05-08': { name: '劳动节后补班', rest: false, wage: 1 },
  '2027-06-09': { name: '端午节', rest: true, wage: 3 },
  '2027-09-15': { name: '中秋节', rest: true, wage: 3 },
  '2027-09-26': { name: '国庆节前补班', rest: false, wage: 1 },
  '2027-10-01': { name: '国庆节', rest: true, wage: 3 },
  '2027-10-02': { name: '国庆节', rest: true, wage: 3 },
  '2027-10-03': { name: '国庆节', rest: true, wage: 3 },
  '2027-10-04': { name: '国庆节', rest: true, wage: 2 },
  '2027-10-05': { name: '国庆节', rest: true, wage: 2 },
  '2027-10-06': { name: '国庆节', rest: true, wage: 2 },
  '2027-10-07': { name: '国庆节', rest: true, wage: 2 },
  '2027-10-09': { name: '国庆节后补班', rest: false, wage: 1 },
};

/** Entry for a `YYYY-MM-DD` key, or undefined on an ordinary day. */
export function holidayOn(dateKey) {
  return HOLIDAYS[dateKey];
}

/** True when the date is a public holiday (classes do not meet). */
export function isRestDay(dateKey) {
  return HOLIDAYS[dateKey]?.rest === true;
}

/** All holiday rows in [from, to], inclusive, as {date,name,rest}. */
export function holidaysBetween(from, to) {
  const out = [];
  for (const date of Object.keys(HOLIDAYS)) {
    if (date >= from && date <= to) out.push({ date, ...HOLIDAYS[date] });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Every holiday row (small, shipped to the panel). */
export function holidayList() {
  return Object.keys(HOLIDAYS).sort().map((date) => ({ date, ...HOLIDAYS[date] }));
}
