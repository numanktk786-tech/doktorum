import { db } from './db';
import type { CurrentUser } from './auth';

export async function audit(actor: CurrentUser | null, action: string, entity: string, entityId?: string | null, detail?: string) {
  await db.auditLog.create({
    data: {
      actorId: actor?.id ?? null,
      actor: actor ? `${actor.name || actor.phone} (${actor.role.toLowerCase()})` : 'Visitor',
      action,
      entity,
      entityId: entityId ?? null,
      detail: detail ?? null
    }
  });
}
