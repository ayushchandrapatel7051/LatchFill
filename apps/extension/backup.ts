import type { Envelope } from '../../packages/vault/codec';

// When the last backup was made, so settings can remind the user. This holds the
// vault's random identifier, its revision and dates, never any saved answer.
const slot = 'backupReminder';
const day = 86_400_000;
type Record = { vault: string; revision?: number; made?: number; later?: number };

async function read(vault: string): Promise<Record> {
  const stored: unknown = (await chrome.storage.local.get(slot))[slot];
  const record = stored && typeof stored === 'object' ? stored as Record : undefined;
  return record?.vault === vault ? record : { vault };
}

export async function noteBackup({ id, revision }: Envelope) {
  await chrome.storage.local.set({ [slot]: { vault: id, revision, made: Date.now() } satisfies Record });
}

export async function remindLater({ id }: Envelope) {
  await chrome.storage.local.set({ [slot]: { ...await read(id), later: Date.now() + 14 * day } satisfies Record });
}

export function forgetBackup() {
  return chrome.storage.local.remove(slot);
}

/** 'none' without any backup, 'old' when changes are a month newer than the last one. */
export async function backupDue({ id, revision }: Envelope): Promise<'none' | 'old' | undefined> {
  const record = await read(id);
  if (Number(record.later) > Date.now()) return;
  if (!Number.isFinite(record.made)) return 'none';
  return record.revision !== revision && Date.now() - record.made! > 30 * day ? 'old' : undefined;
}
