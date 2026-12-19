import Link from 'next/link';
import { db } from '@/lib/db';
import { ActionButton } from '@/components/client';
import { setHospitalPartnerAction, setupDataAction } from '../actions';
import { pageRole } from '../guard';

export default async function AdminHospitals() {
  await pageRole(['ADMIN'], '/admin/hospitals');
  const [areaCount, hospitals, counts] = await Promise.all([
    db.area.count(),
    db.hospital.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { providers: true } } } }),
    db.provider.groupBy({ by: ['hospitalId'], where: { verification: 'VERIFIED', hospitalId: { not: null } }, _count: true })
  ]);
  const verified = new Map(counts.map(c => [c.hospitalId, c._count]));
  const saeed = hospitals.find(h => h.slug === 'saeed-international-hospital');
  return (
    <>
      {(areaCount === 0 || !saeed) && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h3>Set up</h3>
          <p className="meta">Load starting data into this database. Both steps are safe to repeat and never change anything you have edited.</p>
          <div className="row" style={{ marginTop: 10 }}>
            {areaCount === 0 && <ActionButton run={setupDataAction.bind(null, 'base')}>Add pilot sectors</ActionButton>}
            {!saeed && <ActionButton run={setupDataAction.bind(null, 'saeed')} confirm={<>Import Saeed International Hospital and its 26 doctors? They arrive under review and stay hidden until you verify each one.</>}>Import Saeed International Hospital</ActionButton>}
          </div>
        </div>
      )}
      <p className="meta">Switch a hospital on only after the partnership agreement is signed. Until then its public page, “Partner hospital” badge and doctor filter stay hidden. Its doctors appear in search once each one is verified.</p>
      {hospitals.length === 0 && <p className="meta">No hospitals yet.</p>}
      <div className="scroll">
        <table className="data stack">
          <thead><tr><th>Hospital</th><th>Doctors</th><th>Public listing</th><th>Action</th></tr></thead>
          <tbody>
            {hospitals.map(h => (
              <tr key={h.id}>
                <td><b>{h.name}</b><br /><span className="meta">{h.branches.join(' · ')}</span>{h.website && <><br /><a href={h.website} target="_blank" rel="noreferrer">{h.website}</a></>}</td>
                <td>{verified.get(h.id) ?? 0} verified of {h._count.providers}<br /><Link href={`/admin/providers?hospital=${h.id}`}>Review doctors</Link></td>
                <td>{h.partner ? <><span className="badge ok">Partner, listed</span><br /><Link href={`/hospitals/${h.slug}`}>View public page</Link></> : <span className="badge">Hidden</span>}</td>
                <td>
                  {h.partner
                    ? <ActionButton run={setHospitalPartnerAction.bind(null, h.id, false)} confirm={<>Hide {h.name}’s public page and partner badge?</>}>Hide listing</ActionButton>
                    : <ActionButton run={setHospitalPartnerAction.bind(null, h.id, true)} confirm={<>Confirm the partnership agreement with {h.name} is signed? Its page goes public with its services and doctor list. Unverified doctors show as “call to book” until you verify them.</>}>List as partner</ActionButton>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
