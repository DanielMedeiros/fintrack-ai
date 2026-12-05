import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { hasSessionCookie } from '@/lib/server-session';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const authenticated = await hasSessionCookie();
  if (!authenticated) {
    redirect('/login');
  }

  return <AppShell>{children}</AppShell>;
}
