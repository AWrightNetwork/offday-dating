/** Grey placeholders shaped like the content that is loading. Screen readers hear "Loading". */
export default function Skeleton({ kind }: { kind: 'card' | 'rows' | 'profile' | 'chat' }) {
  return (
    <div className={`skel skel-${kind}`} role="status" aria-label="Loading">
      {kind === 'card' && <><div className="sk sk-card" /><div className="sk-acts"><span className="sk sk-round" /><span className="sk sk-round sm" /><span className="sk sk-round" /></div></>}
      {kind === 'profile' && <><div className="sk sk-photo" /><div className="sk sk-line w60 tall" /><div className="sk sk-line w40" /><div className="sk sk-line w80" /></>}
      {kind === 'rows' && [0, 1, 2, 3].map((i) => (
        <div key={i} className="sk-row"><span className="sk sk-av" /><div><div className="sk sk-line w50" /><div className="sk sk-line w70" /></div></div>
      ))}
      {kind === 'chat' && <><div className="sk sk-bub l" /><div className="sk sk-bub r" /><div className="sk sk-bub l w" /><div className="sk sk-bub r" /></>}
    </div>
  );
}
