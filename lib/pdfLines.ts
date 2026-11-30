// Rebuild readable lines from pdf.js text items: items on the same baseline become one line,
// ordered left to right, with wide gaps kept as double spaces (so table columns stay apart).
export type TextItem = { str: string; transform: number[]; width: number };

export function itemsToLines(items: TextItem[]): string[] {
  const rows: { y: number; parts: { x: number; w: number; s: string }[] }[] = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5];
    let row = rows.find((r) => Math.abs(r.y - y) < 2.5);
    if (!row) { row = { y, parts: [] }; rows.push(row); }
    row.parts.push({ x, w: it.width, s: it.str });
  }
  rows.sort((a, b) => b.y - a.y); // PDF y grows upward
  return rows.map((r) => {
    r.parts.sort((a, b) => a.x - b.x);
    let out = '', end = -Infinity;
    for (const p of r.parts) {
      if (out) out += p.x - end > 12 ? '   ' : p.x - end > 1 ? ' ' : '';
      out += p.s; end = p.x + p.w;
    }
    return out.trim();
  });
}
