import * as crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(length = 20): string {
  const bytes = crypto.randomBytes(length);
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    output += BASE32_ALPHABET[bytes[i] % 32];
  }
  return output;
}

function decodeBase32(secret: string): Buffer {
  const cleaned = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of cleaned) {
    const val = BASE32_ALPHABET.indexOf(ch);
    if (val >= 0) bits += val.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

export function verifyTotp(secret: string, token: string, window = 1): boolean {
  if (!/^\d{6}$/.test(token)) return false;
  const key = decodeBase32(secret);
  const counter = Math.floor(Date.now() / 30000);

  for (let offset = -window; offset <= window; offset++) {
    const buf = Buffer.alloc(8);
    buf.writeBigInt64BE(BigInt(counter + offset));
    const hmac = crypto.createHmac('sha1', key).update(buf).digest();
    const pos = hmac[hmac.length - 1] & 0xf;
    const code =
      (((hmac[pos] & 0x7f) << 24) |
        ((hmac[pos + 1] & 0xff) << 16) |
        ((hmac[pos + 2] & 0xff) << 8) |
        (hmac[pos + 3] & 0xff)) %
      1000000;
    if (code.toString().padStart(6, '0') === token) {
      return true;
    }
  }
  return false;
}

export function encryptSecret(plain: string): string {
  const rawKey = (process.env.ENCRYPTION_KEY ?? '0123456789abcdef0123456789abcdef').slice(0, 32).padEnd(32, '0');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(rawKey), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(':');
  const rawKey = (process.env.ENCRYPTION_KEY ?? '0123456789abcdef0123456789abcdef').slice(0, 32).padEnd(32, '0');
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(rawKey), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}
