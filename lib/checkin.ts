// "Did you meet?" check-in timing. No runtime imports, so it unit-tests under Node.
export const CHECKIN_WINDOW_DAYS = 14; // matches answer_meet_checkin in the database

/** Today's date (YYYY-MM-DD) in a city's time zone. */
export function localToday(timeZone: string | undefined, now = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); }
  catch { return now.toISOString().slice(0, 10); }
}

/** Minutes past midnight now, in a city's time zone. */
function localMinutes(timeZone: string | undefined, now: Date) {
  try {
    const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: timeZone || 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now).split(':').map(Number);
    return h * 60 + m;
  } catch { return now.getUTCHours() * 60 + now.getUTCMinutes(); }
}
/** When, on the plan's day, the meetup is surely over: two hours after its time, or the end of its part of the day.
 *  Late-night plans (and anything past midnight) are asked about from the next day. */
export function checkinFromMinutes(slot?: string | null, startTime?: string | null): number {
  if (startTime) { const [h, m] = startTime.split(':').map(Number); return Math.min(h * 60 + (m || 0) + 120, 24 * 60); }
  return slot === 'morning' ? 12 * 60 : slot === 'afternoon' ? 17 * 60 : slot === 'evening' ? 21 * 60 : 24 * 60;
}
/** Ask "Did you meet?" only once the plan is over in its city (never that morning), for up to 14 days after.
 *  The push reminder is separate: the database sends it from 10am the next day. */
export function checkinDue(planDate: string, timeZone: string | undefined, now = new Date(), slot?: string | null, startTime?: string | null) {
  const today = localToday(timeZone, now);
  if (planDate > today) return false;
  if (planDate === today) return localMinutes(timeZone, now) >= checkinFromMinutes(slot, startTime);
  const days = (Date.parse(today) - Date.parse(planDate)) / 864e5;
  return days <= CHECKIN_WINDOW_DAYS;
}
