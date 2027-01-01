'use client';
import Link from 'next/link';
import { play } from '@/lib/feedback';
import { popHeart } from '@/lib/motion';
import Avatar from './Avatar';
import { IconHeart, IconMessage } from './icons';

export type RowPerson = { id: string; first_name: string; match_id: string | null };

/** One person on Crossroads or My Off Day: tap for their profile or chat, with Like or Message on the right. */
export default function PersonRow({ person, photoUrl, subtitle, extra, idea, tag, liked, busy, onLike }: {
  person: RowPerson; photoUrl?: string; subtitle: string; extra?: string | null; idea?: string | null;
  tag: { text: string; on: boolean }; liked: boolean; busy: boolean; onLike: () => void;
}) {
  const x = person;
  return (
    <li>
      <Link className="xr-person" href={x.match_id ? `/matches/${x.match_id}` : `/people/${x.id}`}>
        <span className={x.match_id ? 'xr-ring' : ''}><Avatar name={x.first_name} url={photoUrl} size={46} /></span>
        <span className="xr-who">
          <b>{x.first_name}{x.match_id && <em>Matched</em>}</b>
          <small>{subtitle}</small>
          {extra && <small className="xr-extra">{extra}</small>}
          {idea && <small className="idea-line">{idea}</small>}
          <span className={`xr-tag ${tag.on ? 'on' : ''}`}>{tag.text}</span>
        </span>
      </Link>
      {x.match_id ? (
        <Link className="xr-act msg" href={`/matches/${x.match_id}`} aria-label={`Message ${x.first_name}`}><IconMessage /></Link>
      ) : liked ? (
        <span className="xr-act done" role="img" aria-label={`You liked ${x.first_name}`} title="Liked"><IconHeart /></span>
      ) : (
        <button type="button" className="xr-act like" disabled={busy} aria-label={`Like ${x.first_name}`} onClick={(e) => { popHeart(e.currentTarget); play('like'); onLike(); }}><IconHeart /></button>
      )}
    </li>
  );
}
