// The latest birth date that is 18 or over, the same rule as the database's adults_only check
// (birth_date <= current_date - interval '18 years'), so the date picker never offers a date the database refuses
// and never refuses someone the database would accept. The database's current_date is the UTC date, so this is too.
// 18 * 365.25 days (the old rule) was a day off either way depending on leap years and the time of day.

/** today: YYYY-MM-DD (defaults to the UTC date, as the database uses). Feb 29 minus 18 years is Feb 28, as in Postgres. */
export function latestAdultBirthDate(today: string = new Date().toISOString().slice(0, 10)): string {
  const [y, m, d] = today.slice(0, 10).split('-').map(Number);
  const year = y - 18;
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${year}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
