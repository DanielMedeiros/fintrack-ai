import { redirect } from 'next/navigation';
import { hasSessionCookie } from '@/lib/server-session';

export default async function HomePage() {
  const authenticated = await hasSessionCookie();
  if (authenticated) {
    redirect('/dashboard');
  }
  redirect('/login');
}
