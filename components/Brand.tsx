import Link from 'next/link';
import { Logo } from './icons';
export default function Brand({ right }: { right?: React.ReactNode }) {
  return (
    <div className="top">
      <Link href="/discover" className="brand"><i><Logo /></i>offday<small>dating</small></Link>
      {right}
    </div>
  );
}
