// "Did you meet?" check-in timing. No runtime imports, so it unit-tests under Node.
export const CHECKIN_WINDOW_DAYS = 14; // matches answer_meet_checkin in the database

/** Today's date (YYYY-MM-DD) in a city's time zone. */
export function localToday(timeZone: string | undefined, now = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); }
  catch { return now.toISOString().slice(0, 10); }
}

/** Ask once the plan's day has arrived in its city, for up to 14 days after. */
export function checkinDue(planDate: string, timeZone: string | undefined, now = new Date()) {
  const today = localToday(timeZone, now);
  if (planDate > today) return false;
  const days = (Date.parse(today) - Date.parse(planDate)) / 864e5;
  return days <= CHECKIN_WINDOW_DAYS;
}
