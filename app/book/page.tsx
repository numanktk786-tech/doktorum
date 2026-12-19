import { db } from '@/lib/db';
import { getUser } from '@/lib/auth';
import { bookableKinds, getSettings } from '@/lib/settings';
import { publicDoctor, publicDoctors } from '@/lib/queries';
import { pktDateOf } from '@/lib/rules';
import { PageHead } from '@/components/ui';
import { Wizard } from './Wizard';

export const metadata = { title: 'Book a visit' };
export const dynamic = 'force-dynamic';

export default async function Book({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await getUser();
  const [open, cfg, doctors, items, areas, family] = await Promise.all([
    bookableKinds(),
    getSettings(),
    publicDoctors(sp.area ? { area: sp.area } : {}),
    db.catalogItem.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
    db.area.findMany({ where: { active: true }, orderBy: { code: 'asc' } }),
    user ? db.familyMember.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } }) : []
  ]);
  const item = (i: (typeof items)[number]) => ({ id: i.id, name: i.name, description: i.description, price: i.price, needsFast: i.needsFast });
  return (
    <>
      <PageHead title="Book a visit" lead="Four short steps. Nothing is booked until you confirm on the last one." />
      <section className="band">
        {!open.DOCTOR && !open.NURSING && !open.LAB ? (
          <div className="wrap"><p className="notice warn">Bookings open once our first services are confirmed. Please check back soon.</p></div>
        ) : (
          <Wizard
            open={open}
            doctors={doctors.map(publicDoctor)}
            nursing={items.filter(i => i.kind === 'NURSING').map(item)}
            tests={items.filter(i => i.kind === 'LAB').map(item)}
            areas={areas.map(a => a.code)}
            family={family.map(f => ({ id: f.id, name: f.name, relation: f.relation }))}
            loggedIn={!!user}
            userName={user?.name ?? null}
            today={pktDateOf(new Date())}
            cfg={cfg}
            initial={{ kind: sp.kind, doctor: sp.doctor, item: sp.item, area: sp.area }}
          />
        )}
      </section>
    </>
  );
}
