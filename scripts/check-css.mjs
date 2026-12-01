// Fails if the same class name is given its own base style in more than one style file.
// That is how today's admin label picked up an older style with the same name. Adding to a class
// within its own file (an override, a :hover, a child) is fine; defining it again somewhere else is not.
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../app/styles/', import.meta.url);
const owner = new Map(); // ".chip" -> "base.css"
const problems = [];

function topLevelRules(css) {
  const out = []; let depth = 0, start = 0, sel = '';
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') { if (depth === 0) sel = css.slice(start, i).trim(); depth++; }
    else if (css[i] === '}') { depth--; if (depth === 0) { out.push(sel); start = i + 1; } }
    else if (depth === 0 && css[i] === ';') start = i + 1;
  }
  // Rules inside @media are screen-size adjustments to a class defined elsewhere, so they don't count.
  return out.filter((s) => !s.startsWith('@'));
}

for (const file of readdirSync(dir).filter((f) => f.endsWith('.css')).sort()) {
  for (const selector of topLevelRules(readFileSync(new URL(file, dir), 'utf8'))) {
    for (const part of selector.split(',').map((s) => s.trim())) {
      // A "base style" is a selector that is just one class, like ".chip" (not ".rcard .chip" or ".chip.warn").
      if (!/^\.[\w-]+$/.test(part)) continue;
      const prev = owner.get(part);
      if (prev && prev !== file) problems.push(`${part} is styled in both ${prev} and ${file}`);
      else owner.set(part, file);
    }
  }
}
if (problems.length) { console.error('Style name clashes:\n  ' + problems.join('\n  ')); process.exit(1); }
console.log(`styles: ${owner.size} class names, each styled in one file`);
