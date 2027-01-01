// End of setup (31 Dec): few dates → invite the rest, on web and app; leaving from the summary never resumes setup.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const web = readFileSync(new URL('../../app/onboarding/page.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../../mobile/src/app/onboarding.tsx', import.meta.url), 'utf8');
for (const [name, t, to] of [['web', web, 'href="/me/travel"'], ['app', app, "router.push('/route')"]] as const) {
  assert.match(t, /const MORE_DATES_BELOW = 5;/, `${name}: the threshold`);
  assert.match(t, /MORE_DATES_BELOW > payoff\.dates &&/, `${name}: shown only with few dates`);
  assert.ok(t.includes(to), `${name}: opens the travel schedule`);
  assert.match(t, /Every date is another chance to cross paths\. Paste a whole tour schedule or add them one by one\./, `${name}: same words`);
  assert.match(t, /or take a break any time in Me → Privacy\./, `${name}: snooze called by its new name`);
}
assert.match(web, /if \(n === DONE\) localStorage\.removeItem\(KEY\)/, 'web: summary clears the saved step');
assert.match(app, /n === DONE \? AsyncStorage\.removeItem\(KEY\)/, 'app: summary clears the saved step');
console.log('firstRun: all checks passed');
