'use client';

import { usePathname } from 'next/navigation';

/** Floating "Chat on WhatsApp" button for patients; hidden in staff areas and on booking pages that have their own. */
export function WhatsAppButton({ href, label }: { href: string; label: string }) {
  const path = usePathname();
  if (path.startsWith('/admin') || path.startsWith('/provider') || path.startsWith('/bookings/')) return null;
  return (
    <a className="wa-float" href={href} target="_blank" rel="noreferrer" aria-label={label}>
      <svg viewBox="0 0 32 32" aria-hidden="true" width="26" height="26"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3Zm0 23.6c-2 0-4-.6-5.7-1.6l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6Zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5 1-1.7.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.3 6.3 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.5 4.9c2 .9 2.8 1 3.9.8a3.3 3.3 0 0 0 2.1-1.5 2.7 2.7 0 0 0 .2-1.5c-.1-.1-.3-.2-.6-.4Z"/></svg>
      <span>{label}</span>
    </a>
  );
}
