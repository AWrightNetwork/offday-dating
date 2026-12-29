'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { usePhotoUrls } from './usePhotoUrls';
import { movePhoto, changedPositions } from '@/lib/photoOrder';
import { fileRemoved } from '@/lib/photoRemove';
import { IconX } from './icons';
import { PAUSED_ACTION } from '@/lib/pause';
import { usePauseState } from './usePauseState';

type Photo = { id: string; storage_path: string; position: number };

// Re-draws the image on a canvas before upload. The new JPEG carries no EXIF data,
// so GPS location and camera details never leave the member's phone (audit C8).
async function cleanImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', 0.86));
}

export default function PhotoManager({ uid, onCount }: { uid: string; onCount?: (n: number) => void }) {
  const { paused } = usePauseState();   // emergency pause: no new photos; removing and reordering still work
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [msg, setMsg] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const urls = usePhotoUrls(photos.map((p) => p.storage_path));
  const load = () => createClient().from('photos').select('id, storage_path, position').order('position').then(({ data }) => setPhotos(data ?? []));
  useEffect(() => { load(); }, []);
  useEffect(() => { onCount?.(photos.length); }, [photos.length, onCount]);

  async function add(file?: File) {
    if (!file) return;
    if (paused) return setMsg(PAUSED_ACTION);
    if (!file.type.startsWith('image/')) return setMsg('Choose a photo (JPEG, PNG or WebP).');
    setMsg('Uploading…');
    try {
      const blob = await cleanImage(file);
      const id = crypto.randomUUID();
      const path = `${uid}/${id}.jpg`;
      const sb = createClient();
      const up = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (up.error) throw up.error;
      const pos = photos.length;   // positions stay 0..n-1 (reordering and removing renumber), so this is always last and within 0–5
      const ins = await sb.from('photos').insert({ id, user_id: uid, storage_path: path, position: pos });
      if (ins.error) { await sb.storage.from('photos').remove([path]); throw ins.error; }
      setMsg(''); load();
    } catch { setMsg('Upload failed. Try a different photo.'); }
  }
  // Main photo and order: saved at once, shown at once (the first photo is the main one everywhere).
  async function move(p: Photo, to: number) {
    const next = movePhoto(photos, p.id, to);
    const changes = changedPositions(photos, next);
    setPhotos(next);
    const sb = createClient();
    const results = await Promise.all(changes.map((c) => sb.from('photos').update({ position: c.position }).eq('id', c.id)));
    if (results.some((r) => r.error)) setMsg('Could not save the new order. Try again.');
    load();
  }
  async function remove(p: Photo) {
    const sb = createClient();
    // The file first, and the row only once Storage says the file is gone (S35): a silent refusal must not leave
    // the picture stored with nothing pointing at it.
    if (!fileRemoved(await sb.storage.from('photos').remove([p.storage_path]), p.storage_path)) {
      setMsg('Could not remove that photo. Try again.'); return load();
    }
    const { error } = await sb.from('photos').delete().eq('id', p.id);
    if (error) setMsg('Could not remove that photo. Try again.');
    else {   // close the gap, so the next photo is numbered within 0–5 and the order holds
      const rest = photos.filter((x) => x.id !== p.id);
      const renum = movePhoto(rest, rest[0]?.id ?? '', 0);
      await Promise.all(changedPositions(rest, renum).map((c) => sb.from('photos').update({ position: c.position }).eq('id', c.id)));
    }
    load();
  }
  return (
    <>
      <div className="photos">
        {photos.map((p, i) => (
          <div className="slot" key={p.id} style={{ borderStyle: 'solid', borderColor: 'transparent' }}>
            {urls[p.storage_path] && <img src={urls[p.storage_path]} alt={i === 0 ? 'Main photo' : `Photo ${i + 1}`} />}
            {confirming === p.id ? (
              <div className="photo-confirm" role="group" aria-label={`Remove photo ${i + 1}?`}>
                <b>Remove?</b>
                <div><button className="btn small danger" onClick={() => { setConfirming(null); remove(p); }}>Remove</button>
                  <button className="btn small ghost" onClick={() => setConfirming(null)}>Keep</button></div>
              </div>
            ) : <>
              <button className="x" aria-label={`Remove photo ${i + 1}`} onClick={() => setConfirming(p.id)}><IconX /></button>
              {i === 0 ? <span className="photo-main">Main</span> : (
                <div className="photo-order">
                  <button type="button" className="photo-btn" onClick={() => move(p, 0)}>Make main</button>
                  <button type="button" className="photo-btn" aria-label={`Move photo ${i + 1} earlier`} onClick={() => move(p, i - 1)}>←</button>
                  {i < photos.length - 1 && <button type="button" className="photo-btn" aria-label={`Move photo ${i + 1} later`} onClick={() => move(p, i + 1)}>→</button>}
                </div>)}
            </>}
          </div>
        ))}
        {photos.length < 6 && (
          <label className="slot" htmlFor="photo-in" style={{ cursor: 'pointer' }}>
            <span className="pill">Add photo</span>
            <input id="photo-in" type="file" accept="image/jpeg,image/png,image/webp" className="sr" onChange={(e) => add(e.target.files?.[0])} />
          </label>
        )}
      </div>
      {msg && <p className="meta" role="status">{msg}</p>}
    </>
  );
}
