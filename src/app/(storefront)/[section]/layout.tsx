import { notFound } from 'next/navigation';
import { isSectionSlug } from '@/lib/sections';

/**
 * Turns away unknown addresses before anything is sent. The loading screen lives
 * in (list) for the same reason: once it has started streaming, the answer is
 * already "200 OK" and search engines would index missing pages as real ones.
 */
export default async function SectionLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ section: string }>;
}) {
  if (!isSectionSlug((await params).section)) notFound();
  return children;
}
