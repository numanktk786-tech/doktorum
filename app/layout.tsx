import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Noto_Nastaliq_Urdu, Plus_Jakarta_Sans } from 'next/font/google';
import { getUser, STAFF_ROLES } from '@/lib/auth';
import { partnerHospitals } from '@/lib/queries';
import { myProvider } from '@/lib/provider';
import { getContact } from '@/lib/contact';
import { fmtPhone, waLink } from '@/lib/rules';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { getDict, getLang } from '@/lib/i18n';
import { LangToggle, LogoutButton, MenuToggle } from '@/components/client';
import './globals.css';

const sans = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-sans' });
const urdu = Noto_Nastaliq_Urdu({ subsets: ['arabic'], weight: ['400', '700'], variable: '--font-urdu' });

export const metadata: Metadata = {
  title: { default: 'DOKTORUM', template: '%s · DOKTORUM' },
  description: 'Book verified doctors, home nursing and home lab sample collection in Islamabad.'
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0f5257' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [user, t, lang, partners, contact] = await Promise.all([getUser(), getDict(), getLang(), partnerHospitals(), getContact()]);
  const linked = user ? (await myProvider(user)).state === 'ok' : false;
  const nav: [string, string][] = [['/doctors', t.doctors], ['/services', t.nursing], ['/labs', t.labs], ['/bookings', t.bookings], ['/join', t.join], ['/help', t.help]];
  if (linked) nav.push(['/provider', t.appointments]);
  if (user) nav.push(['/account', t.account]);
  if (user && STAFF_ROLES.includes(user.role)) nav.push(['/admin', t.admin]);
  return (
    <html lang={lang} dir={lang === 'ur' ? 'rtl' : 'ltr'} className={`${sans.variable} ${urdu.variable}`}>
      <body>
        <header>
          <div className="wrap">
            <Link className="logo" href="/" aria-label="DOKTORUM home">
              <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 4 15v20a2 2 0 0 0 2 2h28a2 2 0 0 0 2-2V15Z" fill="#fff" /><path d="M17 17h6v5h5v6h-5v5h-6v-5h-5v-6h5Z" fill="#ff6b4a" /></svg>
              DOKTORUM
            </Link>
            <nav id="nav" aria-label="Main">
              {nav.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
            </nav>
            <div className="hdr-actions">
              <LangToggle lang={lang} label={t.switchLang} />
              {user ? <LogoutButton label={t.logout} /> : <Link className="btn" href="/login" style={{ minHeight: 40, padding: '6px 14px', fontSize: 14 }}>{t.login}</Link>}
              <MenuToggle />
            </div>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="band">
          <div className="wrap">
            <div className="emerg">{t.emergency}</div>
            <div className="cols">
              <div>
                <h3>DOKTORUM</h3>
                <p>Home healthcare and clinic bookings, piloting in selected Islamabad sectors.</p>
              </div>
              <div>
                <h3>Patients</h3>
                <Link href="/doctors">Find a doctor</Link>
                <Link href="/services">Home nursing</Link>
                <Link href="/labs">Lab tests at home</Link>
                <Link href="/bookings">My bookings</Link>
              </div>
              <div>
                <h3>Partners</h3>
                <Link href="/join">Join as a provider</Link>
                {partners.map(h => <Link key={h.slug} href={`/hospitals/${h.slug}`}>{h.name}</Link>)}
              </div>
              <div>
                <h3>Help</h3>
                {contact.whatsapp && <a href={waLink(contact.whatsapp)} target="_blank" rel="noreferrer">WhatsApp {fmtPhone(contact.whatsapp)}</a>}
                {contact.helpline && <a href={`tel:${contact.helpline}`}>Call {fmtPhone(contact.helpline)}</a>}
                <Link href="/help">Support and complaints</Link>
                <Link href="/privacy">Privacy and consent</Link>
              </div>
            </div>
            <small>© {new Date().getFullYear()} DOKTORUM. Not an emergency service.</small>
          </div>
        </footer>
        {contact.whatsapp && <WhatsAppButton href={waLink(contact.whatsapp, lang === 'ur' ? 'السلام علیکم، مجھے DOKTORUM کے بارے میں مدد چاہیے۔' : 'Assalam o Alaikum, I need help with DOKTORUM.')} label={t.whatsapp} />}
      </body>
    </html>
  );
}
