import { redirect } from 'next/navigation';

// offdaydating.com is the marketing site; the app starts at sign-in or Discover.
export default function Home() {
  redirect('/crossroads');
}
