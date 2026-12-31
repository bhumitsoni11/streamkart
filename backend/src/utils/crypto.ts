import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

const getDerivedKey = (): Buffer => {
  const rawSecret = process.env.LICENSE_ENCRYPTION_KEY;
  if (!rawSecret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('CRITICAL: Missing required LICENSE_ENCRYPTION_KEY in production environment.');
    }
    // Deterministic dev/test-only fallback so local unit tests run without production secrets
    return crypto.createHash('sha256').update('streamkart-dev-only-license-key').digest();
  }
  return crypto.createHash('sha256').update(rawSecret).digest();
};

export const encryptLicenseKey = (plaintextKey: string): string => {
  if (typeof plaintextKey !== 'string' || !plaintextKey.trim()) {
    throw new Error('License key cannot be empty.');
  }
  const key = getDerivedKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintextKey.trim(), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
};

export const decryptLicenseKey = (encryptedPayload: string): string => {
  const parts = String(encryptedPayload || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted license key format.');
  }
  const [, ivHex, authTagHex, dataHex] = parts;
  const key = getDerivedKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
};

export const hashLicenseKey = (plaintextKey: string, productId: string): string => {
  const key = getDerivedKey();
  return crypto
    .createHmac('sha256', key)
    .update(`${productId}:${plaintextKey.trim()}`)
    .digest('hex');
};

export const maskLicenseKey = (plaintextKey: string): string => {
  const trimmed = plaintextKey.trim();
  if (trimmed.length <= 4) return '****';
  return `****-${trimmed.slice(-4)}`;
};
