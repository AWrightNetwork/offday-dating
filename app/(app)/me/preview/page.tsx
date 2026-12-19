import Link from 'next/link';
import { requireMember } from '@/lib/session';
import ProfileView from '@/components/ProfileView';
import { localToday } from '@/lib/format';
import { OWN_SELECT, toOwnCard, type OwnRow } from '@/lib/ownCard';

/** Me → Preview (stage 5): your profile exactly as other members see it. */
export default async function Preview() {
  const { supabase, user } = await requireMember();
  const [{ data: p }, { data: ph }] = await Promise.all([
    supabase.from('profiles').select(OWN_SELECT).eq('id', user.id).single(),
    supabase.from('photos').select('storage_path').order('position'),
  ]);
  if (!p) return null;
  const card = toOwnCard(p as unknown as OwnRow, ((ph ?? []) as { storage_path: string }[]).map((x) => x.storage_path), localToday());
  return (
    <>
      <div className="me-preview-head">
        <Link href="/me" className="back" aria-label="Back to Me">←</Link>
        <h1>Preview</h1>
        <Link href="/me#profile" className="me-preview-edit">Edit</Link>
      </div>
      <div className="note" style={{ marginBottom: 16 }}><b>This is what other members see.</b> Shared days are worked out for each member, so they aren’t shown here.</div>
      <div className="me-preview-body"><ProfileView card={card} preview /></div>
    </>
  );
}
