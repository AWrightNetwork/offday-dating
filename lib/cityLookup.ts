// City names for city fields, fetched together (performance audit, 20 Dec: the Me page asked for each of 9 cities
// in a separate request). Lookups made in the same moment go out as one request; answers are kept for the session.
export type CityRow = { id: number; name: string; region: string | null; country: string };

export function makeCityLookup(fetchMany: (ids: number[]) => PromiseLike<CityRow[]>) {
  const known = new Map<number, Promise<CityRow | null>>();
  let waiting: { id: number; resolve: (c: CityRow | null) => void }[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  async function flush() {
    const batch = waiting; waiting = []; timer = null;
    const ids = [...new Set(batch.map((b) => b.id))];
    let rows: CityRow[] = [];
    try { rows = (await fetchMany(ids)) ?? []; } catch { rows = []; }
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const id of ids) if (!byId.has(id)) known.delete(id);   // not found or failed: ask again next time
    for (const b of batch) b.resolve(byId.get(b.id) ?? null);
  }
  return function lookup(id: number): Promise<CityRow | null> {
    let p = known.get(id);
    if (!p) {
      p = new Promise((resolve) => { waiting.push({ id, resolve }); if (!timer) timer = setTimeout(flush, 0); });
      known.set(id, p);
    }
    return p;
  };
}
