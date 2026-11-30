import PinMark from '@/components/PinMark';
export default function Loading() {
  return <div className="loader" role="status" aria-label="Loading"><PinMark animated loop /></div>;
}
