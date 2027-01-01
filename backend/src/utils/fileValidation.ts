import crypto from 'crypto';
import path from 'path';

export const UPLOAD_CATEGORIES = [
  'product_image',
  'bundle_image',
  'profile_avatar',
  'digital_asset',
  'bundle_asset',
  'seller_file',
  'order_delivery',
  'service_image',
  'service_enquiry_attachment',
] as const;

export type UploadCategory = (typeof UPLOAD_CATEGORIES)[number];

export interface CategoryPolicy {
  visibility: 'public' | 'private';
  prefix: string;
  maxSizeBytes: number;
  allowedExtensions: readonly string[];
  allowedMimeTypes: readonly string[];
}

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;
const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;

const DIGITAL_EXTENSIONS = [
  '.zip',
  '.pdf',
  '.epub',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
  '.json',
  '.md',
] as const;

const DIGITAL_MIMES = [
  'application/zip',
  'application/x-zip-compressed',
  'application/pdf',
  'application/epub+zip',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/markdown',
  'application/json',
] as const;

export const UPLOAD_CATEGORY_POLICIES: Record<UploadCategory, CategoryPolicy> = {
  product_image: {
    visibility: 'public',
    prefix: 'public/products',
    maxSizeBytes: 5 * 1024 * 1024, // 5 MB
    allowedExtensions: IMAGE_EXTENSIONS,
    allowedMimeTypes: IMAGE_MIMES,
  },
  bundle_image: {
    visibility: 'public',
    prefix: 'public/bundles',
    maxSizeBytes: 5 * 1024 * 1024, // 5 MB
    allowedExtensions: IMAGE_EXTENSIONS,
    allowedMimeTypes: IMAGE_MIMES,
  },
  profile_avatar: {
    visibility: 'public',
    prefix: 'public/avatars',
    maxSizeBytes: 2 * 1024 * 1024, // 2 MB
    allowedExtensions: IMAGE_EXTENSIONS,
    allowedMimeTypes: IMAGE_MIMES,
  },
  digital_asset: {
    visibility: 'private',
    prefix: 'private/products',
    maxSizeBytes: 100 * 1024 * 1024, // 100 MB
    allowedExtensions: DIGITAL_EXTENSIONS,
    allowedMimeTypes: DIGITAL_MIMES,
  },
  bundle_asset: {
    visibility: 'private',
    prefix: 'private/bundles',
    maxSizeBytes: 100 * 1024 * 1024, // 100 MB
    allowedExtensions: DIGITAL_EXTENSIONS,
    allowedMimeTypes: DIGITAL_MIMES,
  },
  seller_file: {
    visibility: 'private',
    prefix: 'private/seller',
    maxSizeBytes: 25 * 1024 * 1024, // 25 MB
    allowedExtensions: DIGITAL_EXTENSIONS,
    allowedMimeTypes: DIGITAL_MIMES,
  },
  order_delivery: {
    visibility: 'private',
    prefix: 'private/orders',
    maxSizeBytes: 50 * 1024 * 1024, // 50 MB
    allowedExtensions: DIGITAL_EXTENSIONS,
    allowedMimeTypes: DIGITAL_MIMES,
  },
  service_image: {
    visibility: 'public',
    prefix: 'public/services',
    maxSizeBytes: 5 * 1024 * 1024, // 5 MB
    allowedExtensions: IMAGE_EXTENSIONS,
    allowedMimeTypes: IMAGE_MIMES,
  },
  service_enquiry_attachment: {
    visibility: 'private',
    prefix: 'private/enquiries',
    maxSizeBytes: 25 * 1024 * 1024, // 25 MB
    allowedExtensions: DIGITAL_EXTENSIONS,
    allowedMimeTypes: DIGITAL_MIMES,
  },
};

export class FileValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const isValidUploadCategory = (category: unknown): category is UploadCategory => {
  return typeof category === 'string' && (UPLOAD_CATEGORIES as readonly string[]).includes(category);
};

/**
 * Inspects actual file magic bytes so spoofed extensions or forged client Content-Type headers are rejected.
 */
export const detectMagicMime = (buffer: Buffer): string | null => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // PDF: %PDF-
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }

  // ZIP / EPUB (PK\x03\x04 or PK\x05\x06)
  if (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) || (buffer[2] === 0x05 && buffer[3] === 0x06))
  ) {
    return 'application/zip';
  }

  // Reject Windows PE executables (MZ), ELF binaries, Mach-O, and SVG/HTML scripts
  if (buffer[0] === 0x4d && buffer[1] === 0x5a) return 'application/x-msdownload';
  if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
    return 'application/x-elf';
  }

  const headUtf8 = buffer.subarray(0, Math.min(buffer.length, 512)).toString('utf8').trimStart().toLowerCase();
  if (headUtf8.startsWith('<svg') || headUtf8.startsWith('<!doctype html') || headUtf8.startsWith('<html') || headUtf8.startsWith('<script')) {
    return 'text/html';
  }

  // Check if strictly valid printable UTF-8 text (no null bytes)
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  if (!sample.includes(0x00)) {
    return 'text/plain';
  }

  return null;
};

const EXT_TO_ALLOWED_MIMES: Record<string, readonly string[]> = {
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
  '.webp': ['image/webp'],
  '.pdf': ['application/pdf'],
  '.zip': ['application/zip', 'application/x-zip-compressed'],
  '.epub': ['application/epub+zip', 'application/zip'],
  '.txt': ['text/plain'],
  '.md': ['text/plain', 'text/markdown'],
  '.json': ['application/json', 'text/plain'],
};

export const sanitizeFilename = (originalName: string): { baseName: string; ext: string } => {
  const rawBase = path.posix.basename(String(originalName || '').replace(/\\/g, '/'));
  const ext = path.posix.extname(rawBase).toLowerCase();
  const stem = rawBase.slice(0, rawBase.length - ext.length);
  const safeStem = stem
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  return {
    baseName: safeStem || 'file',
    ext,
  };
};

export const validateObjectKey = (objectKey: unknown): string => {
  if (typeof objectKey !== 'string' || !objectKey.trim()) {
    throw new FileValidationError('Object key is required.', 400);
  }
  const key = objectKey.trim();
  if (
    key.startsWith('/') ||
    key.includes('\\') ||
    key.includes('..') ||
    key.includes('\0') ||
    /%2e/i.test(key) ||
    /%2f/i.test(key) ||
    /%5c/i.test(key)
  ) {
    throw new FileValidationError('Unsafe object key rejected (path traversal detected).', 400);
  }
  if (!/^(public|private)\/[a-zA-Z0-9/_.-]+$/.test(key)) {
    throw new FileValidationError('Object key does not match allowed storage key format.', 400);
  }
  return key;
};

export const buildUniqueObjectKey = (params: {
  category: UploadCategory;
  originalName: string;
  entityId?: string;
}): string => {
  const policy = UPLOAD_CATEGORY_POLICIES[params.category];
  const { baseName, ext } = sanitizeFilename(params.originalName);
  const safeEntity = params.entityId
    ? String(params.entityId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
    : 'general';
  const uniqueId = crypto.randomUUID();
  const key = `${policy.prefix}/${safeEntity || 'general'}/${uniqueId}-${baseName}${ext}`;
  return validateObjectKey(key);
};

export const validateUploadMetadata = (params: {
  category: unknown;
  originalName: unknown;
  mimeType: unknown;
  fileSize: unknown;
}): {
  category: UploadCategory;
  policy: CategoryPolicy;
  ext: string;
  normalizedMime: string;
  size: number;
} => {
  if (!isValidUploadCategory(params.category)) {
    throw new FileValidationError('Unsupported upload category.', 400);
  }
  const policy = UPLOAD_CATEGORY_POLICIES[params.category];

  if (typeof params.originalName !== 'string' || !params.originalName.trim()) {
    throw new FileValidationError('Original filename is required.', 400);
  }
  if (
    params.originalName.includes('..') ||
    params.originalName.includes('\0') ||
    /%2e/i.test(params.originalName)
  ) {
    throw new FileValidationError('Unsafe filename rejected.', 400);
  }

  const { ext } = sanitizeFilename(params.originalName);
  if (!ext || !policy.allowedExtensions.includes(ext)) {
    throw new FileValidationError(
      `Unsupported file extension '${ext || 'none'}' for ${params.category}.`,
      400
    );
  }

  const normalizedMime = String(params.mimeType || '').split(';')[0].trim().toLowerCase();
  if (!normalizedMime || !policy.allowedMimeTypes.includes(normalizedMime)) {
    throw new FileValidationError(
      `Unsupported MIME type '${normalizedMime || 'unknown'}' for ${params.category}.`,
      400
    );
  }

  const expectedForExt = EXT_TO_ALLOWED_MIMES[ext] || [];
  if (!expectedForExt.includes(normalizedMime)) {
    throw new FileValidationError(
      `MIME type '${normalizedMime}' does not match file extension '${ext}'.`,
      400
    );
  }

  const size = Number(params.fileSize);
  if (!Number.isFinite(size) || size <= 0) {
    throw new FileValidationError('File cannot be empty.', 400);
  }
  if (size > policy.maxSizeBytes) {
    throw new FileValidationError(
      `File size exceeds maximum limit of ${Math.round(policy.maxSizeBytes / (1024 * 1024))} MB for ${params.category}.`,
      400
    );
  }

  return {
    category: params.category,
    policy,
    ext,
    normalizedMime,
    size,
  };
};

export const validateBufferedUpload = (params: {
  buffer: Buffer;
  category: unknown;
  originalName: unknown;
  mimeType: unknown;
}) => {
  if (!Buffer.isBuffer(params.buffer) || params.buffer.length === 0) {
    throw new FileValidationError('Uploaded file buffer is empty.', 400);
  }

  const meta = validateUploadMetadata({
    category: params.category,
    originalName: params.originalName,
    mimeType: params.mimeType,
    fileSize: params.buffer.length,
  });

  const detectedMime = detectMagicMime(params.buffer);
  const expectedForExt = EXT_TO_ALLOWED_MIMES[meta.ext] || [];

  // Map detected zip/plain magic signatures to valid extensions (.epub/.zip and .txt/.md/.json)
  const isMagicCompatible =
    detectedMime !== null &&
    (expectedForExt.includes(detectedMime) ||
      (detectedMime === 'application/zip' && meta.ext === '.epub') ||
      (detectedMime === 'text/plain' && (meta.ext === '.json' || meta.ext === '.md')));

  if (!isMagicCompatible) {
    throw new FileValidationError(
      `File content signature (${detectedMime || 'unknown'}) does not match claimed extension '${meta.ext}'.`,
      400
    );
  }

  // Additional structural check for JSON files
  if (meta.ext === '.json') {
    try {
      JSON.parse(params.buffer.toString('utf8'));
    } catch {
      throw new FileValidationError('Invalid JSON file content.', 400);
    }
  }

  const checksum = crypto.createHash('sha256').update(params.buffer).digest('hex');

  return {
    ...meta,
    checksum,
    detectedMime,
  };
};

export const validateSafeExternalUrl = (rawUrl: unknown): string => {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new FileValidationError('A valid HTTPS external URL is required.', 400);
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 2048) {
    throw new FileValidationError('External URL exceeds maximum allowed length.', 400);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new FileValidationError('Malformed external URL.', 400);
  }

  if (parsed.protocol !== 'https:') {
    throw new FileValidationError('Only HTTPS hosted/external URLs are permitted.', 400);
  }
  if (parsed.username || parsed.password) {
    throw new FileValidationError('External URL must not contain embedded credentials.', 400);
  }
  const hostLower = parsed.hostname.toLowerCase();
  if (
    hostLower === 'localhost' ||
    hostLower === '127.0.0.1' ||
    hostLower === '0.0.0.0' ||
    hostLower === '::1' ||
    hostLower.endsWith('.local') ||
    hostLower.endsWith('.internal') ||
    /^10\./.test(hostLower) ||
    /^192\.168\./.test(hostLower) ||
    /^169\.254\./.test(hostLower)
  ) {
    throw new FileValidationError('Private or internal network URLs are not permitted.', 400);
  }

  return parsed.toString();
};
