import Link from 'next/link';
import { StatusPage } from '@/components/site/status-page';
import { buttonClass } from '@/components/ui/button';

export default function AdminNotFound() {
  return (
    <StatusPage title="Not found" text="It may have been removed, or it isn't part of the sections you manage.">
      <Link href="/admin" className={buttonClass()}>Dashboard</Link>
    </StatusPage>
  );
}
