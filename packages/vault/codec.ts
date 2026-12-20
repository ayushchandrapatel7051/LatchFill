import { record, uuid, validate, type Vault } from './schema';

const encoder = new TextEncoder();
const maxPlain = 2 * 1024 * 1024;
export const maxBackup = 2 * maxPlain;
const iterations = 600_000;
const kdf = 'PBKDF2-SHA256';
const algorithm = 'AES-256-GCM';

type Header = {
  format: 1;
  id: string;
  revision: number;
  kdf: typeof kdf;
  iterations: typeof iterations;
  algorithm: typeof algorithm;
  salt: string;
  iv: string;
};
export type Envelope = Header & { ciphertext: string };
export type Unlocked = { key: CryptoKey; envelope: Envelope; data: Vault };

function base64(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function decode(value: unknown, min: number, max = min) {
  if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4) throw Error();
  const raw = atob(value);
  if (raw.length < min || raw.length > max || btoa(raw) !== value) throw Error();
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

// Accept only the compact serialization we emit. Duplicate keys, even escaped
// spellings, cannot round-trip through the parser byte for byte.
function parse(raw: string, max: number): unknown {
  if (typeof raw !== 'string' || raw.length > max || encoder.encode(raw).length > max) throw Error();
  const value: unknown = JSON.parse(raw);
  if (JSON.stringify(value) !== raw) throw Error();
  return value;
}

export function parseEnvelope(raw: string): Envelope {
  const e = parse(raw, maxBackup);
  if (!record(e, ['format', 'id', 'revision', 'kdf', 'iterations', 'algorithm', 'salt', 'iv', 'ciphertext']) ||
      e.format !== 1 || !uuid(e.id) || typeof e.revision !== 'number' || !Number.isSafeInteger(e.revision) ||
      e.revision < 1 || e.kdf !== kdf || e.iterations !== iterations || e.algorithm !== algorithm) throw Error();
  decode(e.salt, 16);
  decode(e.iv, 12);
  decode(e.ciphertext, 17, maxPlain + 16);
  return e as Envelope;
}

async function derive(phrase: string, salt: string, session?: Uint8Array) {
  if (typeof phrase !== 'string' || !phrase.length || phrase.length > 4096) throw Error();
  const bytes = encoder.encode(phrase);
  try {
    if (new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) !== phrase) throw Error();
    const material = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveBits']);
    const derived = new Uint8Array(await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', salt: decode(salt, 16), iterations,
    }, material, 256));
    try {
      session?.set(derived);
      return await importKey(derived);
    } finally { derived.fill(0); }
  } finally { bytes.fill(0); }
}

function params(h: Header) {
  return {
    name: 'AES-GCM', iv: decode(h.iv, 12), tagLength: 128,
    additionalData: encoder.encode(JSON.stringify([
      h.format, h.id, h.revision, h.kdf, h.iterations, h.algorithm, h.salt, h.iv,
    ])),
  };
}

async function decrypt(envelope: Envelope, key: CryptoKey) {
  const bytes = new Uint8Array(await crypto.subtle.decrypt(params(envelope), key,
    decode(envelope.ciphertext, 17, maxPlain + 16)));
  try {
    const data = parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes), maxPlain);
    validate(data);
    return data;
  } finally { bytes.fill(0); }
}

function importKey(bytes: Uint8Array<ArrayBuffer>) {
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function resume(raw: string, bytes: Uint8Array<ArrayBuffer>): Promise<Unlocked> {
  const envelope = parseEnvelope(raw);
  if (bytes.length !== 32) throw Error();
  const key = await importKey(bytes);
  return { key, envelope, data: await decrypt(envelope, key) };
}

export async function unlock(raw: string, phrase: string, session?: Uint8Array): Promise<Unlocked> {
  try {
    const envelope = parseEnvelope(raw);
    const key = await derive(phrase, envelope.salt, session);
    return { key, envelope, data: await decrypt(envelope, key) };
  } catch { throw Error('Unable to open vault'); }
}

async function seal(data: Vault, key: CryptoKey, salt: string, id: string, revision: number): Promise<Unlocked> {
  validate(data);
  if (!Number.isSafeInteger(revision) || revision < 1 || !uuid(id)) throw Error();
  const header: Header = { format: 1, id, revision, kdf, iterations, algorithm, salt,
    iv: base64(crypto.getRandomValues(new Uint8Array(12))) };
  const raw = JSON.stringify(data);
  const bytes = encoder.encode(raw);
  try {
    if (bytes.length > maxPlain) throw Error();
    const ciphertext = base64(new Uint8Array(await crypto.subtle.encrypt(params(header), key, bytes)));
    const envelope = { ...header, ciphertext };
    const checked = await decrypt(envelope, key);
    if (JSON.stringify(checked) !== raw) throw Error();
    return { key, envelope, data: checked };
  } finally { bytes.fill(0); }
}

export async function create(data: Vault, phrase: string, session?: Uint8Array) {
  const salt = base64(crypto.getRandomValues(new Uint8Array(16)));
  return seal(data, await derive(phrase, salt, session), salt, crypto.randomUUID(), 1);
}

export function revise(current: Unlocked, draft: Vault) {
  const { salt, id, revision } = current.envelope;
  return seal(draft, current.key, salt, id, revision + 1);
}

export async function rotate(raw: string, current: string, replacement: string) {
  const { data, envelope } = await unlock(raw, current);
  const salt = base64(crypto.getRandomValues(new Uint8Array(16)));
  return seal(data, await derive(replacement, salt), salt, envelope.id, envelope.revision + 1);
}
