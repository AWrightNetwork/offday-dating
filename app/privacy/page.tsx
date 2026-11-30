import { CONTACT_EMAIL } from '@/lib/legal';
import LegalPage from '@/components/LegalPage';
export const metadata = { title: 'Privacy · Off Day Dating' };
export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <p>Off Day Dating (&ldquo;Off Day&rdquo;) is a dating and social app for people who work on the road.</p>
      <h2>What we collect</h2>
      <p>Your email address (to sign you in), your profile (first name, date of birth, role, home base, bio, photos and preferences), your travel schedule (dates and cities), your likes, passes, blocks, matches and messages, reports you make, and your private discretion settings (tour and company names).</p>
      <h2>Who sees what</h2>
      <ul>
        <li>Other members see your first name, age (never your birth date), role, home base, bio and photos, but only if your settings allow them to see you.</li>
        <li>Your travel schedule is never shown in full. A member only sees the dates and cities they share with you.</li>
        <li>Your tour, production and company names are never shown to anyone. They are used only to hide you from people on the same tour, production or company.</li>
        <li>Your messages can be read only by you and the person you matched with.</li>
        <li>Who you liked, passed on or blocked is never shown to anyone.</li>
        <li>The Off Day team can see member records and reports to run the service and keep members safe.</li>
      </ul>
      <h2>Photos</h2>
      <p>Photos are re-encoded in your browser before upload, which removes location and camera data. They are stored privately and shown only to members allowed to see your profile.</p>
      <h2>Deleting your account</h2>
      <p>You can delete your account in Me at any time. This permanently removes your profile, photos, travel dates, likes, matches and messages. Reports you made about others may be kept without your name to protect members.</p>
      <h2>Where data is stored</h2>
      <p>Data is stored with Supabase (database, sign-in and files) and the app is hosted on Vercel, in the United States.</p>
      <h2>Credits</h2>
      <p>City data from <a href="https://www.geonames.org/">GeoNames</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
      <h2>Contact</h2>
      <p>Questions or requests: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
    </LegalPage>
  );
}
