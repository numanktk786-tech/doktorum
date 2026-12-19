'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function AdminNav({ links }: { links: [string, string][] }) {
  const path = usePathname();
  return (
    <nav className="admin-nav" aria-label="Admin">
      {links.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}
    </nav>
  );
}
