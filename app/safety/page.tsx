import LegalPage from '@/components/LegalPage';
import { CONTACT_EMAIL, NO_BACKGROUND_CHECKS } from '@/lib/legal';
export const metadata = { title: 'Safety · Off Day Dating' };

export default function Safety() {
  return (
    <LegalPage title="Safety">
      <p className="disclosure">{NO_BACKGROUND_CHECKS}</p>
      <p>&ldquo;Work checked&rdquo; on a profile means the Off Day team checked that someone works in entertainment or travels for work. It does not mean we checked their criminal record or their character.</p>

      <h2>Safety tips for meeting someone</h2>
      <ul>
        <li><b>Keep it in the app at first.</b> Get to know someone before sharing your number, social accounts or where you&apos;re staying.</li>
        <li><b>Meet in public.</b> Pick a busy caf&eacute;, restaurant or bar, not a hotel room, bus or private venue area.</li>
        <li><b>Tell someone.</b> Let a friend or someone you work with know who you&apos;re meeting, where and when, and check in after.</li>
        <li><b>Get yourself there and back.</b> Use your own ride or a rideshare so you can leave whenever you want.</li>
        <li><b>Watch your drink and your limits.</b> Never leave a drink unattended.</li>
        <li><b>Protect your schedule.</b> Don&apos;t share your full tour, production or travel schedule, venue access or credentials.</li>
        <li><b>Never send money.</b> Anyone who asks for money, gift cards or crypto is running a scam. Report them.</li>
        <li><b>Trust your gut.</b> You can leave, unmatch, block or report at any time, and the other person is not told who reported them.</li>
      </ul>

      <h2>How to get help</h2>
      <ul>
        <li>In danger right now: call <b>911</b> (or your local emergency number).</li>
        <li>Sexual assault support (US): RAINN, <b>800-656-4673</b> or online.rainn.org.</li>
        <li>Domestic violence support (US): <b>800-799-7233</b> or text START to 88788.</li>
        <li>Report a member: use <b>Report</b> on their profile or in your chat. Reports go only to the Off Day team.</li>
        <li>Email us: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</li>
      </ul>

      <h2>Our safety policy</h2>
      <h3>Age</h3>
      <p>Off Day is for adults 18 and over. Members give their date of birth when they join and confirm they are 18 or older. The database refuses any profile with an age under 18, and members can report anyone they believe is under 18; we remove those accounts.</p>
      <h3>Identity</h3>
      <p>During the founding beta, every member joins by invitation or by approval from the Off Day team. The team may verify that a member works in entertainment or travels for work, for example from credits, a call sheet, a laminate or a trusted reference, and only then shows &ldquo;Work checked&rdquo; on their profile. We do not verify government ID and we do not run criminal background checks.</p>
      <h3>Reports and enforcement</h3>
      <p>Every profile and chat has Report and Block. Blocking takes effect immediately in both directions and ends any match. The Off Day team reviews every report as quickly as it can and may suspend or remove accounts that break our Terms.</p>
      <h3>Privacy as safety</h3>
      <p>Your full schedule is never shown to anyone. Members see only the dates and cities they share with you. You can hide from your own tour, production or company, reveal a city only on the day, or snooze while you&apos;re home.</p>
    </LegalPage>
  );
}
