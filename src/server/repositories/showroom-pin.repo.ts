// Showroom PIN queries (ADR-143): the bcrypt hash and its version on the SiteSetting singleton.
import { db } from "@/lib/db";

export type PinState = { hash: string | null; version: number };

export async function findPinState(): Promise<PinState | null> {
  const row = await db.siteSetting.findUnique({
    where: { id: 1 },
    select: { showroomPinHash: true, showroomPinVersion: true },
  });
  return row ? { hash: row.showroomPinHash, version: row.showroomPinVersion } : null;
}

/**
 * Saves a new hash and bumps the version (every existing unlock stops working). `expectedHash`
 * guards against two admins changing it at once: the update only applies if the hash is still the
 * one that was checked. Returns the new version, or null when nothing changed.
 */
export async function savePinHash(
  hash: string,
  expectedHash: string | null,
): Promise<number | null> {
  const res = await db.siteSetting.updateMany({
    where: { id: 1, showroomPinHash: expectedHash },
    data: { showroomPinHash: hash, showroomPinVersion: { increment: 1 } },
  });
  if (res.count !== 1) return null;
  const row = await db.siteSetting.findUnique({
    where: { id: 1 },
    select: { showroomPinVersion: true },
  });
  return row?.showroomPinVersion ?? null;
}
