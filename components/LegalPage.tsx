import Brand from './Brand';
export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="shell prose" style={{ paddingBottom: 40 }}>
      <Brand />
      <div className="note warn">Draft for the founding beta. To be reviewed by a lawyer before public launch.</div>
      <h1>{title}</h1>
      {children}
    </main>
  );
}
