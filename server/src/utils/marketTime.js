/** Indian cash session (NSE/BSE): 09:15–15:30 IST, Mon–Fri. Forex assumed 24h. */

const IST = 'Asia/Kolkata';

export function istCalendarYmd(date = new Date()) {
  return date.toLocaleDateString('en-CA', { timeZone: IST });
}

/** Minutes since midnight IST (0–1439). */
export function istMinutesSinceMidnight(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
}

export function istWeekday(date = new Date()) {
  return date.toLocaleDateString('en-US', { timeZone: IST, weekday: 'short' });
}

/** True if weekday and within 09:15–15:30 IST (inclusive start, inclusive end minute). */
export function isIndianCashSessionOpen(date = new Date()) {
  const wd = istWeekday(date);
  if (['Sat', 'Sun'].includes(wd)) return false;
  const mins = istMinutesSinceMidnight(date);
  const open = 9 * 60 + 15;
  const close = 15 * 60 + 30;
  return mins >= open && mins <= close;
}

/** Unix seconds for 15:30 IST on the given IST calendar day of `base`. */
export function istDayCloseUnixSeconds(base = new Date()) {
  const ymd = istCalendarYmd(base);
  const [Y, M, D] = ymd.split('-').map(Number);
  // 15:30 IST == 10:00 UTC (IST fixed UTC+5:30)
  return Math.floor(Date.UTC(Y, M - 1, D, 10, 0, 0) / 1000);
}

/** Next 09:15 IST open unix (walk forward days, skip Sat/Sun). */
export function nextIndianSessionOpenUnixSeconds(base = new Date()) {
  let d = new Date(base.getTime());
  for (let i = 0; i < 12; i++) {
    const wd = istWeekday(d);
    const ymd = istCalendarYmd(d);
    const [Y, M, D] = ymd.split('-').map(Number);
    const openUtc = Math.floor(Date.UTC(Y, M - 1, D, 3, 45, 0) / 1000); // 09:15 IST = 03:45 UTC
    if (!['Sat', 'Sun'].includes(wd) && base.getTime() / 1000 < openUtc) {
      return openUtc;
    }
    d = new Date(d.getTime() + 24 * 60 * 60 * 1000);
    d.setUTCHours(12, 0, 0, 0);
  }
  return Math.floor(base.getTime() / 1000) + 3600;
}
