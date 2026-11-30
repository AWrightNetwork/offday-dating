import LegalPage from '@/components/LegalPage';
export const metadata = { title: 'Terms · Off Day Dating' };
export default function Terms() {
  return (
    <LegalPage title="Terms of service">
      <h2>Who can use Off Day</h2>
      <p>You must be 18 or older. During the founding beta, membership is by invitation or approval. Tell the truth about your age and your work.</p>
      <h2>Your conduct</h2>
      <ul>
        <li>No harassment, threats, hate, or sexual content sent without consent.</li>
        <li>No fake profiles, impersonation, spam, scams or selling.</li>
        <li>Respect discretion: don&apos;t share other members&apos; profiles, routing or messages outside the app.</li>
      </ul>
      <h2>Safety</h2>
      <p>Off Day does not run criminal background checks. &ldquo;Verified crew&rdquo; means the Off Day team has checked that someone works in touring; it is not a guarantee of character. Meet in public and tell someone where you&apos;re going.</p>
      <h2>Moderation</h2>
      <p>We may suspend or remove accounts that break these terms. Use Report on any profile or chat.</p>
      <h2>The beta</h2>
      <p>The founding beta is free and may change, pause or have bugs. We&apos;ll tell members about material changes.</p>
      <h2>Contact</h2>
      <p>[CONTACT EMAIL]</p>
    </LegalPage>
  );
}
