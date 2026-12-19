import { PageHead } from '@/components/ui';
import { LoginForm } from './LoginForm';

export const metadata = { title: 'Log in' };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : '/bookings';
  return (
    <>
      <PageHead title="Log in" lead="Use your mobile number or email. We send you a one-time code; there is no password to remember." />
      <section className="band"><div className="wrap"><LoginForm next={safe} /></div></section>
    </>
  );
}
