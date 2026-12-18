'use client';
import { signOutHere } from '@/lib/signOutHere';

export default function SignOutButton() {
  return <button className="btn ghost" onClick={async () => { await signOutHere(); window.location.href = '/'; }}>Sign out</button>;
}
