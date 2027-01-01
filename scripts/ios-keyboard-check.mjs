// Reads a Maestro iOS hierarchy (stdin) and checks that the element labelled by argv[2] sits fully above the keyboard.
// Keyboard top = the highest single-letter key (the software keyboard's q…p row). Exit 0 pass, 1 fail, 2 no keyboard.
const want = new RegExp(process.argv[2] ?? '^Send like with note');
let s = ''; process.stdin.on('data', (d) => (s += d)).on('end', () => {
  const nodes = []; const walk = (n) => { if (!n) return; nodes.push(n); (n.children || []).forEach(walk); };
  walk(JSON.parse(s));
  const box = (n) => { const m = String(n.attributes?.bounds || '').match(/\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/); return m ? m.slice(1).map(Number) : null; };
  const label = (n) => [n.attributes?.accessibilityText, n.attributes?.text].filter(Boolean).join(' ');
  const keys = nodes.filter((n) => /^[a-z]$/i.test(label(n).trim()) && box(n)).map(box);
  const target = nodes.filter((n) => want.test(label(n)) && box(n)).map(box);
  if (!keys.length) { console.log('✗ no software keyboard found on screen (hardware keyboard connected?)'); process.exit(2); }
  if (!target.length) { console.log(`✗ nothing labelled ${want} on screen`); process.exit(1); }
  const kbTop = Math.min(...keys.map((b) => b[1])) - 8;   // a little above the top key row (the keyboard's edge)
  const t = target.sort((a, b) => a[3] - b[3])[0];
  const ok = t[3] <= kbTop;
  console.log(`${ok ? '✓' : '✗'} ${want.source}: y ${t[1]}–${t[3]}; keyboard's top key row at y ${kbTop + 8} (screen points)`);
  process.exit(ok ? 0 : 1);
});
