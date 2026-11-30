import Link from 'next/link';
/* eslint-disable @next/next/no-img-element */
export default function Brand({ right, white = false }: { right?: React.ReactNode; white?: boolean }) {
  return (
    <div className="top brandbar">
      <Link href="/crossroads" className="brand" aria-label="Off Day Dating home">
        <img src={white ? '/brand/wordmark-white.png' : '/brand/wordmark.png'} alt="Off Day Dating" width={154} height={28} />
      </Link>
      {right}
    </div>
  );
}
