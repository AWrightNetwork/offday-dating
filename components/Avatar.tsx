'use client';
export default function Avatar({ name, url, size = 48 }: { name: string; url?: string; size?: number }) {
  return (
    <span className="av" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {url ? <img src={url} alt="" /> : (name || '?').charAt(0).toUpperCase()}
    </span>
  );
}
