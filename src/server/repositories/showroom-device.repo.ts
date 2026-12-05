// Salesmen and their connected phones (ADR-116). Codes and tokens are stored only as SHA-256
// hashes: the database never holds anything a phone could be impersonated with.
import { db } from "@/lib/db";
import { normalizeSalesman } from "@/lib/showroom";

export type SalesmanWithPhones = {
  id: number;
  name: string;
  phones: { id: number; label: string | null; pairedAt: Date; lastUsedAt: Date | null }[];
};

/** Active salesmen A–Z with their connected phones (pending codes left out). */
export async function findSalesmenWithPhones(): Promise<SalesmanWithPhones[]> {
  const rows = await db.showroomSalesman.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      devices: {
        where: { tokenHash: { not: null } },
        orderBy: { pairedAt: "asc" },
        select: { id: true, label: true, pairedAt: true, lastUsedAt: true },
      },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    phones: r.devices.map((d) => ({
      id: d.id,
      label: d.label,
      pairedAt: d.pairedAt ?? new Date(0),
      lastUsedAt: d.lastUsedAt,
    })),
  }));
}

export async function findActiveSalesmanNames(): Promise<string[]> {
  const rows = await db.showroomSalesman.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return rows.map((r) => r.name);
}

/** Adds a salesman, or brings back one removed earlier (same name, any case). */
export async function upsertSalesman(name: string): Promise<{ id: number; name: string }> {
  const { salesman, key } = normalizeSalesman(name);
  return db.showroomSalesman.upsert({
    where: { nameKey: key },
    create: { name: salesman, nameKey: key },
    update: { name: salesman, active: true },
    select: { id: true, name: true },
  });
}

/** Removes a salesman from the list and disconnects all their phones (their leads stay). */
export async function deactivateSalesman(id: number): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const found = await tx.showroomSalesman.updateMany({
      where: { id, active: true },
      data: { active: false },
    });
    await tx.showroomDevice.deleteMany({ where: { salesmanId: id } });
    return found.count > 0;
  });
}

/** A new connect code for a salesman; their earlier unused code stops working. */
export async function createPairCode(
  salesmanId: number,
  codeHash: string,
  expiresAt: Date,
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const salesman = await tx.showroomSalesman.findFirst({
      where: { id: salesmanId, active: true },
      select: { id: true },
    });
    if (!salesman) return false;
    await tx.showroomDevice.deleteMany({ where: { salesmanId, tokenHash: null } });
    await tx.showroomDevice.create({ data: { salesmanId, codeHash, codeExpiresAt: expiresAt } });
    return true;
  });
}

/**
 * Uses a connect code: the pending row becomes the phone (token hash set, code cleared) in one
 * conditional update, so a code works once even if two phones race. Returns the salesman's name.
 */
export async function pairWithCode(
  codeHash: string,
  tokenHash: string,
  label: string,
  now: Date,
): Promise<string | null> {
  const used = await db.showroomDevice.updateMany({
    where: {
      codeHash,
      tokenHash: null,
      codeExpiresAt: { gt: now },
      salesman: { active: true },
    },
    data: { tokenHash, codeHash: null, codeExpiresAt: null, label, pairedAt: now, lastUsedAt: now },
  });
  if (used.count === 0) return null;
  const device = await db.showroomDevice.findUnique({
    where: { tokenHash },
    select: { salesman: { select: { name: true } } },
  });
  return device?.salesman.name ?? null;
}

/** Last use is written at most once an hour per phone. */
const TOUCH_EVERY_MS = 3_600_000;

/** The phone a token belongs to, if it's still connected and its salesman still active. */
export async function findDeviceByToken(
  tokenHash: string,
  now: Date,
): Promise<{ id: number; salesman: string } | null> {
  const device = await db.showroomDevice.findUnique({
    where: { tokenHash },
    select: { id: true, lastUsedAt: true, salesman: { select: { name: true, active: true } } },
  });
  if (!device || !device.salesman.active) return null;
  if (!device.lastUsedAt || now.getTime() - device.lastUsedAt.getTime() > TOUCH_EVERY_MS) {
    await db.showroomDevice.update({ where: { id: device.id }, data: { lastUsedAt: now } });
  }
  return { id: device.id, salesman: device.salesman.name };
}

export async function deleteDevice(id: number): Promise<boolean> {
  const gone = await db.showroomDevice.deleteMany({ where: { id, tokenHash: { not: null } } });
  return gone.count > 0;
}

export async function countPairFailures(since: Date): Promise<number> {
  return db.showroomPairFailure.count({ where: { at: { gte: since } } });
}

/** Records a wrong code; rows older than a day are cleared on the way. */
export async function recordPairFailure(now: Date): Promise<void> {
  await db.showroomPairFailure.deleteMany({
    where: { at: { lt: new Date(now.getTime() - 86_400_000) } },
  });
  await db.showroomPairFailure.create({ data: { at: now } });
}
