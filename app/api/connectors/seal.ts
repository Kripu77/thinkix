import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG = { authTagLength: 16 };

export interface Sealed {
  sealed: string;
  keyVersion: number;
}

function readKeys() {
  const entries = (process.env.CONNECTOR_KEYS ?? '').split(',').filter(Boolean);
  return entries.map((entry) => {
    const [version, key] = entry.split(':');
    return { version: Number(version), key: Buffer.from(key, 'base64') };
  });
}

export const readNewestVersion = () => readKeys()[0]?.version;

export function seal(text: string, place: string): Sealed {
  const [newest] = readKeys();
  if (!newest) throw new Error('CONNECTOR_KEYS is not set.');
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, newest.key, iv, TAG).setAAD(Buffer.from(place));
  const parts = [iv, cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()];
  return { sealed: Buffer.concat(parts).toString('base64url'), keyVersion: newest.version };
}

export function open({ sealed, keyVersion }: Sealed, place: string): string {
  const found = readKeys().find(({ version }) => version === keyVersion);
  if (!found) throw new Error(`CONNECTOR_KEYS has no key ${keyVersion}.`);
  const bytes = Buffer.from(sealed, 'base64url');
  const decipher = createDecipheriv(ALGORITHM, found.key, bytes.subarray(0, IV_BYTES), TAG)
    .setAAD(Buffer.from(place))
    .setAuthTag(bytes.subarray(-TAG.authTagLength));
  return decipher.update(bytes.subarray(IV_BYTES, -TAG.authTagLength), undefined, 'utf8') + decipher.final('utf8');
}
