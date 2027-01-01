import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import {
  buildUniqueObjectKey,
  sanitizeFilename,
  UploadCategory,
  UPLOAD_CATEGORY_POLICIES,
  validateBufferedUpload,
  validateObjectKey,
  validateUploadMetadata,
} from '../utils/fileValidation';

export class R2StorageError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
  }
}

export interface R2ClientLike {
  send(command: any): Promise<any>;
}

type SignedUrlGenerator = (client: any, command: any, options: { expiresIn: number }) => Promise<string>;

let cachedS3Client: R2ClientLike | null = null;
let overrideS3Client: R2ClientLike | null = null;
let signUrlImpl: SignedUrlGenerator = (client, command, options) =>
  getSignedUrl(client, command, options);

export const setR2TestOverrides = (overrides?: {
  client?: R2ClientLike | null;
  signUrl?: SignedUrlGenerator | null;
}) => {
  overrideS3Client = overrides?.client ?? null;
  signUrlImpl =
    overrides?.signUrl ?? ((client, command, options) => getSignedUrl(client, command, options));
};

const getR2Config = () => {
  const accountId = process.env.R2_ACCOUNT_ID || env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME || env.R2_BUCKET_NAME || 'streamkart-assets';
  const endpoint =
    process.env.R2_ENDPOINT ||
    env.R2_ENDPOINT ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');
  const publicUrl = (process.env.R2_PUBLIC_URL || env.R2_PUBLIC_URL || '').replace(/\/+$/, '');

  return { accountId, accessKeyId, secretAccessKey, bucketName, endpoint, publicUrl };
};

export const getR2Client = (): R2ClientLike => {
  if (overrideS3Client) return overrideS3Client;
  if (cachedS3Client) return cachedS3Client;

  const { accessKeyId, secretAccessKey, endpoint } = getR2Config();
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new R2StorageError(
      'Cloudflare R2 storage credentials are not configured on the server.',
      503
    );
  }

  cachedS3Client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return cachedS3Client;
};

export const buildPublicAssetUrl = (objectKey: string): string | null => {
  const safeKey = validateObjectKey(objectKey);
  if (!safeKey.startsWith('public/')) {
    return null;
  }
  const { publicUrl } = getR2Config();
  if (!publicUrl) return null;
  return `${publicUrl}/${safeKey}`;
};

export interface UploadFileInput {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  category: UploadCategory;
  entityId?: string;
  metadata?: Record<string, string>;
}

export interface UploadFileResult {
  objectKey: string;
  bucket: string;
  contentType: string;
  size: number;
  checksum: string;
  etag?: string;
  visibility: 'public' | 'private';
  publicUrl: string | null;
}

export const uploadFile = async (input: UploadFileInput): Promise<UploadFileResult> => {
  const validated = validateBufferedUpload({
    buffer: input.buffer,
    category: input.category,
    originalName: input.originalName,
    mimeType: input.mimeType,
  });

  const objectKey = buildUniqueObjectKey({
    category: validated.category,
    originalName: input.originalName,
    entityId: input.entityId,
  });

  const { bucketName } = getR2Config();
  const client = getR2Client();

  const sanitizedMeta: Record<string, string> = {
    category: validated.category,
    checksum: validated.checksum,
  };
  if (input.metadata) {
    for (const [k, v] of Object.entries(input.metadata)) {
      const safeK = k.toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (safeK && typeof v === 'string' && v.length <= 256) {
        sanitizedMeta[safeK] = v;
      }
    }
  }

  try {
    const response = await client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
        Body: input.buffer,
        ContentType: validated.normalizedMime,
        ContentLength: validated.size,
        Metadata: sanitizedMeta,
      })
    );

    logger.info(`R2 upload succeeded: key=${objectKey} size=${validated.size}`);

    return {
      objectKey,
      bucket: bucketName,
      contentType: validated.normalizedMime,
      size: validated.size,
      checksum: validated.checksum,
      etag: response?.ETag,
      visibility: validated.policy.visibility,
      publicUrl:
        validated.policy.visibility === 'public' ? buildPublicAssetUrl(objectKey) : null,
    };
  } catch (err: any) {
    logger.error(`R2 upload failed for key=${objectKey}:`, err?.message || 'Storage error');
    throw new R2StorageError('Failed to upload file to object storage.', 502);
  }
};

export const deleteFile = async (objectKey: string): Promise<{ deleted: boolean; objectKey: string }> => {
  const safeKey = validateObjectKey(objectKey);
  const { bucketName } = getR2Config();
  const client = getR2Client();

  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucketName,
        Key: safeKey,
      })
    );
    logger.info(`R2 delete succeeded: key=${safeKey}`);
    return { deleted: true, objectKey: safeKey };
  } catch (err: any) {
    logger.error(`R2 delete failed for key=${safeKey}:`, err?.message || 'Storage error');
    throw new R2StorageError('Failed to delete file from object storage.', 502);
  }
};

export interface FileMetadataResult {
  objectKey: string;
  contentType: string;
  contentLength: number;
  etag?: string;
  lastModified?: Date;
  metadata?: Record<string, string>;
}

export const getFileMetadata = async (objectKey: string): Promise<FileMetadataResult | null> => {
  const safeKey = validateObjectKey(objectKey);
  const { bucketName } = getR2Config();
  const client = getR2Client();

  try {
    const head = await client.send(
      new HeadObjectCommand({
        Bucket: bucketName,
        Key: safeKey,
      })
    );

    return {
      objectKey: safeKey,
      contentType: head?.ContentType || 'application/octet-stream',
      contentLength: Number(head?.ContentLength || 0),
      etag: head?.ETag,
      lastModified: head?.LastModified,
      metadata: head?.Metadata,
    };
  } catch (err: any) {
    const status = err?.$metadata?.httpStatusCode;
    if (err?.name === 'NotFound' || err?.Code === 'NotFound' || status === 404) {
      return null;
    }
    logger.error(`R2 HeadObject failed for key=${safeKey}:`, err?.message || 'Storage error');
    throw new R2StorageError('Failed to retrieve object metadata.', 502);
  }
};

export const generatePresignedUploadUrl = async (params: {
  originalName: string;
  mimeType: string;
  fileSize: number;
  category: UploadCategory;
  entityId?: string;
  expiresInSeconds?: number;
}) => {
  const validated = validateUploadMetadata({
    category: params.category,
    originalName: params.originalName,
    mimeType: params.mimeType,
    fileSize: params.fileSize,
  });

  const objectKey = buildUniqueObjectKey({
    category: validated.category,
    originalName: params.originalName,
    entityId: params.entityId,
  });

  const expiresIn = Math.min(600, Math.max(60, Number(params.expiresInSeconds || 300)));
  const { bucketName } = getR2Config();
  const client = getR2Client();

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: objectKey,
    ContentType: validated.normalizedMime,
    ContentLength: validated.size,
  });

  const uploadUrl = await signUrlImpl(client, command, { expiresIn });

  return {
    uploadUrl,
    objectKey,
    expiresIn,
    maxSizeBytes: UPLOAD_CATEGORY_POLICIES[validated.category].maxSizeBytes,
    contentType: validated.normalizedMime,
    visibility: validated.policy.visibility,
  };
};

export const generatePresignedDownloadUrl = async (params: {
  objectKey: string;
  downloadFilename?: string;
  expiresInSeconds?: number;
  verifyExists?: boolean;
}) => {
  const safeKey = validateObjectKey(params.objectKey);
  const { bucketName } = getR2Config();
  const client = getR2Client();

  if (params.verifyExists !== false) {
    const metadata = await getFileMetadata(safeKey);
    if (!metadata) {
      throw new R2StorageError('Requested digital asset file was not found in storage.', 404);
    }
  }

  const expiresIn = Math.min(300, Math.max(30, Number(params.expiresInSeconds || 120)));

  let contentDisposition: string | undefined;
  if (params.downloadFilename) {
    const { baseName, ext } = sanitizeFilename(params.downloadFilename);
    contentDisposition = `attachment; filename="${baseName}${ext}"`;
  }

  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: safeKey,
    ...(contentDisposition ? { ResponseContentDisposition: contentDisposition } : {}),
  });

  const downloadUrl = await signUrlImpl(client, command, { expiresIn });

  return {
    downloadUrl,
    expiresIn,
  };
};
