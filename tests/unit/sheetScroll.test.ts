// A vertical ScrollView inside a Sheet can't be scrolled on Android (the sheet already scrolls), which hid the
// Send button of the plan sheet on phone-sized screens (found by the emulator journey, 18 Dec). Keep it out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : []; });

test('no vertical scroller inside a sheet in the app', () => {
  for (const f of files('mobile/src')) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/<Sheet[\s\S]*?<\/Sheet>/g)) {
      const nested = [...m[0].matchAll(/<ScrollView([^>]*)>/g)].filter((x) => !/\bhorizontal\b/.test(x[1]));
      assert.equal(nested.length, 0, `${f}: a vertical ScrollView inside <Sheet> (the sheet scrolls already)`);
    }
  }
});
