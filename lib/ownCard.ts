// Me → Preview (stage 5): your own profile as other members see it. Built from your own rows (profile, photos),
// with no shared days: those differ for each member and are shown as a note instead.
import type { Card } from './format';

/** Whole years between a birth date and today (both YYYY-MM-DD), as the database's age_years does. */
export function ageYears(birth: string, today: string): number {
  const [by, bm, bd] = birth.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = today.slice(0, 10).split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

export type OwnRow = {
  id: string; first_name: string; birth_date: string; role_title: string | null; bio: string | null;
  mode: Card['mode']; verification: string;
  role: { name: string } | null; city: { name: string } | null;
};

/** The columns to select for OwnRow. */
export const OWN_SELECT = 'id, first_name, birth_date, role_title, bio, mode, verification, role:role_categories(name), city:cities(name)';

export function toOwnCard(p: OwnRow, photoPaths: string[], today: string): Card {
  return {
    id: p.id, first_name: p.first_name, age: ageYears(p.birth_date, today), role_title: p.role_title, role_category: p.role?.name ?? null,
    home_city: p.city?.name ?? null, bio: p.bio, mode: p.mode, verified: p.verification === 'verified', photo_paths: photoPaths, shared: [],
  };
}
