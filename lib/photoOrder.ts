// No runtime imports: shared by the web, the app and the unit tests.
/** Move one photo to a new place (0 = the main photo) and number them 0, 1, 2… in the new order. */
export function movePhoto<T extends { id: string; position: number }>(photos: T[], id: string, to: number): T[] {
  const list = [...photos].sort((a, b) => a.position - b.position);
  const from = list.findIndex((p) => p.id === id);
  if (from < 0) return list;
  const [p] = list.splice(from, 1);
  list.splice(Math.max(0, Math.min(to, list.length)), 0, p);
  return list.map((x, i) => ({ ...x, position: i }));
}
/** The rows whose position changed, for saving. */
export function changedPositions<T extends { id: string; position: number }>(before: T[], after: T[]) {
  const was = new Map(before.map((p) => [p.id, p.position]));
  return after.filter((p) => was.get(p.id) !== p.position).map((p) => ({ id: p.id, position: p.position }));
}
