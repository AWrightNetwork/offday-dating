import assert from 'node:assert/strict';
import { hurtful, scamSignal } from '../../lib/safetyText.ts';

const cases: [string, number, ReturnType<typeof scamSignal>][] = [
  ['Can you send me the code I just sent to your phone?', 3, 'code'],
  ['My uncle taught me crypto trading, I can show you the platform', 5, 'crypto'],
  ['I make good money with bitcoin', 5, 'crypto'],
  ['Could you lend me $300 for my flight? I will pay you back', 8, 'money'],
  ['Can you buy me some gift cards', 8, 'money'],
  ['Add me on WhatsApp, I am rarely on here', 2, 'offapp'],
  ['Text me on telegram', 4, 'offapp'],
  ['whatsapp is easier for the tour group chat', 40, null], // later in a chat: no nudge
  ['Want to grab tacos on our off day in Denver?', 2, null],
  ['The load-out took forever, money well spent on that crew though', 6, null],
  ['Kickoff is at 7', 3, null],
  ['The code on the venue door is 4421', 3, null],
  ['Our FOH guy invested in a new console', 3, null],
];
for (const [text, n, want] of cases) assert.equal(scamSignal(text, n), want, text);

for (const t of ['you are so stupid', 'send nudes', 'ugly', 'b1tch', 'shut up']) assert.equal(hurtful(t), true, t);
for (const t of ['Stupidly early call time tomorrow', 'Hoedown at the fair?', 'the shutup button on the console', 'I lost my laptop']) assert.equal(hurtful(t), false, t);
console.log('safetyText: all checks passed');
