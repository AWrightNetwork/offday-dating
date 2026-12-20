'use client';
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from 'react';
import type { Card } from '@/lib/format';
import { isSmallScreen, layerFor, photoFit } from '@/lib/discoverPhoto';
import { roleLine } from '@/lib/overlap';
import { usePhotoUrls } from './usePhotoUrls';

/** "How you appear in Discover" (approved 19 Dec): each photo at this screen's shape (a phone's shape on a computer),
 *  cropped and worded exactly as Discover shows it, so members can reorder photos if the words cover their face. */
export default function DiscoverStrip({ card }: { card: Card }) {
  const paths = card.photo_paths.slice(0, 6);
  const urls = usePhotoUrls(paths);
  const [shapes, setShapes] = useState<Record<string, number>>({});
  const [screen, setScreen] = useState({ w: 390, h: 844 });
  useEffect(() => { const on = () => setScreen(window.innerWidth <= 560 ? { w: window.innerWidth, h: window.innerHeight } : { w: 390, h: 844 }); on(); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  if (!paths.length) return <p className="meta">Add a photo to see how you appear in Discover.</p>;
  const small = isSmallScreen(screen.h);
  const role = roleLine(card.role_title, card.role_category);
  return (
    <section className="dstrip" aria-label="How you appear in Discover">
      <div className="pv-k">HOW YOU APPEAR IN DISCOVER</div>
      <div className="dstrip-row">
        {paths.map((p, i) => {
          const u = urls[p]; const fit = u && shapes[u] ? photoFit(shapes[u], 1) : 'fill';
          const layer = layerFor(i, false);
          return (
            <figure key={p}>
              <div className={`dstrip-phone ${small ? 'small' : ''}`} style={{ aspectRatio: `${screen.w} / ${screen.h}`, containerType: 'inline-size' } as React.CSSProperties}>
                {u && <img className={fit === 'card' ? 'is-card' : ''} src={u} alt={`Photo ${i + 1} as Discover shows it`}
                  onLoad={(e) => { const im = e.currentTarget; if (im.naturalWidth) setShapes((m) => ({ ...m, [u]: im.naturalWidth / im.naturalHeight })); }} />}
                <div className="dstrip-fade" />
                <div className="dstrip-words">
                  <b className={layer === 'identity' ? 'big' : ''}>{card.first_name} <span>{card.age}</span></b>
                  {layer === 'identity' && role && <small>{role}</small>}
                  {layer === 'identity' && card.bio && <i>“{card.bio}”</i>}
                </div>
                <div className="dstrip-btns"><span /><span /><span /></div>
              </div>
              <figcaption>Photo {i + 1}{fit === 'card' ? ' · shown as a card' : ''}</figcaption>
            </figure>
          );
        })}
      </div>
      <p className="meta">Exact crop and where the words sit{screen.w === 390 ? ' on a phone' : ' on this phone'}. If the words cover your face, move a different photo first in Edit.</p>
    </section>
  );
}
