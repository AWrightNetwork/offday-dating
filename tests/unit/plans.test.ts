import { strict as assert } from 'node:assert';
import { respondError } from '../../lib/planErrors.ts';
assert.equal(respondError('That day has passed.'), 'That day has passed.');
assert.equal(respondError('You’re no longer in the same city that day. Suggest another time.'), 'You’re no longer in the same city that day. Suggest another time.');
assert.equal(respondError('not available'), 'This chat has ended.');
assert.equal(respondError(undefined), 'That did not save. Try again.');
console.log('plans: ok');

// Share My Date picks the soonest accepted plan that hasn't passed in its own city, never by the UTC date.
{
  const { nextSharePlan } = await import('../../lib/plans.ts');
  const ny = { name: 'New York', region: 'NY', country: 'US', timezone: 'America/New_York' };
  const tokyo = { name: 'Tokyo', region: null, country: 'JP', timezone: 'Asia/Tokyo' };
  const base = { match_id: 'm', proposer_id: 'u', slot: 'evening', start_time: '20:00', kind: 'drinks', place: 'Bar', note: null, created_at: '2026-12-01T00:00:00Z' } as const;
  const tonight = { ...base, id: 'a', plan_date: '2026-12-22', status: 'accepted', city: ny } as const;
  const later = { ...base, id: 'b', plan_date: '2026-12-28', status: 'accepted', city: ny } as const;
  const proposed = { ...base, id: 'c', plan_date: '2026-12-22', status: 'proposed', city: ny } as const;
  // 9pm in New York on 22 Dec is 02:00 UTC on 23 Dec: tonight's plan is still the one to share.
  const nyEvening = new Date('2026-12-23T02:00:00Z');
  assert.equal(nextSharePlan([later, tonight, proposed], nyEvening)?.id, 'a');
  // The next morning in New York it has passed; the later plan is shared.
  assert.equal(nextSharePlan([later, tonight], new Date('2026-12-23T14:00:00Z'))?.id, 'b');
  // Tokyo is ahead of UTC: at 23:00 UTC on 22 Dec it is already 23 Dec there, so a 22 Dec Tokyo plan has passed.
  const tokyoPast = { ...tonight, id: 't', city: tokyo };
  assert.equal(nextSharePlan([tokyoPast], new Date('2026-12-22T23:00:00Z')), undefined);
  assert.equal(nextSharePlan([], nyEvening), undefined);
  console.log('plans (Share My Date uses the city’s date): ok');
}
