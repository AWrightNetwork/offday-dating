// Chat safety signals, checked on the phone. Hate speech and threats are refused by the database
// (content filter); these are the softer layers on top:
//   hurtful(): "Are you sure?" before sending something likely to hurt (Tinder's 2021 approach)
//   scamSignal(): a warning under an incoming message that matches common romance-scam moves

const norm = (t: string) =>
  t.toLowerCase().replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4]/g, 'a').replace(/[5$]/g, 's')
    .replace(/([a-z])[.*_-]+(?=[a-z])/g, '$1');
const words = (list: string[]) => new RegExp(`(^|[^a-z])(${list.join('|')})($|[^a-z])`);

const HURTFUL = words(['bitch', 'bitches', 'whore', 'slut', 'cunt', 'hoe', 'ugly', 'fatass', 'fat ass', 'stupid', 'idiot', 'dumbass', 'loser',
  'send nudes', 'nudes', 'shut up', 'go to hell', 'piece of shit', 'pathetic', 'worthless']);

export function hurtful(text: string): boolean {
  return HURTFUL.test(norm(text));
}

export type ScamKind = 'money' | 'crypto' | 'offapp' | 'code';

const MONEY = /(^|\W)(send (me )?(money|cash|\$)|wire (me|transfer)|western union|moneygram|gift ?cards?|itunes card|steam card|cash ?app|venmo|zelle|paypal|lend me|loan me|need (some )?money|pay (for|my) (my )?(ticket|flight|visa|bill|rent))(\W|$)/;
const CRYPTO = /\b(crypto|bitcoin|btc|usdt|ethereum|binance|coinbase|trading (platform|app|account)|forex|invest(ment|ing)? (opportunity|platform|app)|guaranteed (return|profit)|double your money|my uncle.*(trad|invest)|mining pool)\b/;
const OFFAPP = /\b(whats ?app|telegram|wechat|signal app|kik|google hangouts|hangouts|line app|text me (on|at)|my number is|add me on)\b/;
const CODE = /\b(verification code|the code (i|we) (just )?sent|send (me )?the code|6.digit code|confirm (your|the) code)\b/;

/** The strongest scam signal in an incoming message, or null. Off-app moves only count early in a chat. */
export function scamSignal(text: string, messagesSoFar: number): ScamKind | null {
  const t = norm(text);
  if (CODE.test(t)) return 'code';
  if (CRYPTO.test(t)) return 'crypto';
  if (MONEY.test(t)) return 'money';
  if (messagesSoFar < 20 && OFFAPP.test(t)) return 'offapp';
  return null;
}

export const SCAM_COPY: Record<ScamKind, string> = {
  code: 'Never share a code sent to your phone or email. Scammers use it to take over accounts.',
  crypto: 'Investment and crypto tips from a match are a common scam. Never send money or move it to an app they suggest.',
  money: 'Never send money, gift cards or payment-app transfers to someone you haven’t met, whatever the story.',
  offapp: 'Asked to move to another app? Many scams start that way. It’s safest to keep chatting here until you’ve met.',
};
