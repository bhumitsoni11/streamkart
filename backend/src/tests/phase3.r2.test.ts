import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';

process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/streamkart_test_unused';
process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'test-project';
process.env.FIREBASE_CLIENT_EMAIL =
  process.env.FIREBASE_CLIENT_EMAIL || 'test@test-project.iam.gserviceaccount.com';
process.env.FIREBASE_PRIVATE_KEY =
  process.env.FIREBASE_PRIVATE_KEY ||
  '-----BEGIN PRIVATE KEY-----\nMIIBVQIBADANBgkqhkiG9w0BAQEFAASCAT8wggE7AgEAAkEA0\n-----END PRIVATE KEY-----\n';
process.env.ADMIN_EMAIL = 'admin@streamkart.in';
process.env.CLIENT_URL = 'https://streamkart.in';
process.env.R2_ACCOUNT_ID = '8e9c2e23b8f6b7f97bedcde225697d5b';
process.env.R2_BUCKET_NAME = 'streamkart-assets';
process.env.R2_PUBLIC_URL = 'https://cdn.streamkart.in';

import app from '../app';
import { firebaseAuth } from '../config/firebase';
import { User } from '../models/User';
import { Product } from '../models/Product';
import { Order } from '../models/Order';
import { DigitalAsset } from '../models/DigitalAsset';
import { OrderEntitlement } from '../models/OrderEntitlement';
import {
  deleteFile,
  generatePresignedDownloadUrl,
  generatePresignedUploadUrl,
  getFileMetadata,
  setR2TestOverrides,
  uploadFile,
} from '../services/r2.service';
import {
  FileValidationError,
  validateBufferedUpload,
  validateObjectKey,
  validateUploadMetadata,
} from '../utils/fileValidation';

let server: http.Server;
let baseUrl: string;

const makeObjectId = () => new mongoose.Types.ObjectId();

const stubMethod = <T extends object, K extends keyof T>(obj: T, key: K, impl: any): (() => void) => {
  const original = obj[key];
  (obj as any)[key] = impl;
  return () => {
    (obj as any)[key] = original;
  };
};

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const VALID_ZIP_BUFFER = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00]);

const requestJson = async (
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: any } = {}
) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, body: json };
};

const requestMultipart = async (
  path: string,
  formData: FormData,
  headers: Record<string, string> = {}
) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers,
    body: formData,
  });
  const json = await res.json();
  return { status: res.status, body: json };
};

describe('Phase 3 Cloudflare R2 Storage & Digital Delivery Suite', () => {
  const mockR2Objects = new Map<
    string,
    { body: Buffer; contentType: string; contentLength: number; etag: string; metadata: Record<string, string> }
  >();

  before(async () => {
    setR2TestOverrides({
      client: {
        send: async (cmd: any) => {
          const name = cmd.constructor?.name;
          if (name === 'PutObjectCommand') {
            mockR2Objects.set(cmd.input.Key, {
              body: cmd.input.Body,
              contentType: cmd.input.ContentType,
              contentLength: cmd.input.ContentLength,
              etag: '"mock-etag-123"',
              metadata: cmd.input.Metadata || {},
            });
            return { ETag: '"mock-etag-123"' };
          }
          if (name === 'HeadObjectCommand') {
            const obj = mockR2Objects.get(cmd.input.Key);
            if (!obj) {
              const err: any = new Error('NotFound');
              err.name = 'NotFound';
              err.$metadata = { httpStatusCode: 404 };
              throw err;
            }
            return {
              ContentType: obj.contentType,
              ContentLength: obj.contentLength,
              ETag: obj.etag,
              LastModified: new Date(),
              Metadata: obj.metadata,
            };
          }
          if (name === 'DeleteObjectCommand') {
            mockR2Objects.delete(cmd.input.Key);
            return {};
          }
          throw new Error(`Unsupported mock S3 command: ${name}`);
        },
      },
      signUrl: async (_client, cmd, options) => {
        const op = cmd.constructor?.name === 'PutObjectCommand' ? 'put' : 'get';
        return `https://signed.r2.example.com/${cmd.input.Bucket}/${encodeURIComponent(
          cmd.input.Key
        )}?op=${op}&expires=${options.expiresIn}`;
      },
    });

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    setR2TestOverrides();
    mockR2Objects.clear();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  test('Successful file upload, metadata retrieval, presigned URL generation, and deletion via R2 service', async () => {
    const uploaded = await uploadFile({
      buffer: VALID_ZIP_BUFFER,
      originalName: 'StreamKart Template Pack!.zip',
      mimeType: 'application/zip',
      category: 'digital_asset',
      entityId: 'prod123',
    });

    assert.match(uploaded.objectKey, /^private\/products\/prod123\/[a-f0-9-]+-streamkart-template-pack\.zip$/);
    assert.equal(uploaded.visibility, 'private');
    assert.equal(uploaded.publicUrl, null);
    assert.equal(uploaded.bucket, 'streamkart-assets');

    // Metadata retrieval
    const meta = await getFileMetadata(uploaded.objectKey);
    assert.ok(meta);
    assert.equal(meta.contentType, 'application/zip');
    assert.equal(meta.contentLength, VALID_ZIP_BUFFER.length);

    // Presigned download URL
    const dl = await generatePresignedDownloadUrl({
      objectKey: uploaded.objectKey,
      downloadFilename: 'Template Pack.zip',
      expiresInSeconds: 120,
    });
    assert.match(dl.downloadUrl, /op=get&expires=120/);

    // Presigned upload URL
    const up = await generatePresignedUploadUrl({
      originalName: 'cover.png',
      mimeType: 'image/png',
      fileSize: 2048,
      category: 'product_image',
      entityId: 'prod123',
    });
    assert.match(up.uploadUrl, /op=put&expires=300/);
    assert.match(up.objectKey, /^public\/products\/prod123\//);

    // File deletion & post-delete missing metadata check
    const del = await deleteFile(uploaded.objectKey);
    assert.equal(del.deleted, true);
    const missingMeta = await getFileMetadata(uploaded.objectKey);
    assert.equal(missingMeta, null);
  });

  test('Invalid file rejection: spoofed magic bytes, unsafe extensions, and path traversal', () => {
    // Windows PE binary pretending to be image/png
    const fakeExeAsPng = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    assert.throws(
      () =>
        validateBufferedUpload({
          buffer: fakeExeAsPng,
          category: 'product_image',
          originalName: 'malware.png',
          mimeType: 'image/png',
        }),
      (err: any) => err instanceof FileValidationError && err.statusCode === 400
    );

    // SVG/XSS pretending to be png
    const svgAsPng = Buffer.from('<svg onload="alert(1)"></svg>', 'utf8');
    assert.throws(
      () =>
        validateBufferedUpload({
          buffer: svgAsPng,
          category: 'product_image',
          originalName: 'avatar.png',
          mimeType: 'image/png',
        }),
      (err: any) => err instanceof FileValidationError
    );

    // Disallowed extension (.exe)
    assert.throws(
      () =>
        validateUploadMetadata({
          category: 'digital_asset',
          originalName: 'installer.exe',
          mimeType: 'application/x-msdownload',
          fileSize: 1024,
        }),
      (err: any) => err instanceof FileValidationError
    );

    // Path traversal keys rejected
    assert.throws(() => validateObjectKey('../../etc/passwd'), FileValidationError);
    assert.throws(() => validateObjectKey('private/%2e%2e/secret.zip'), FileValidationError);
    assert.throws(() => validateObjectKey('/public/products/a.png'), FileValidationError);
  });

  test('Oversized file rejection enforces category size limits', () => {
    // profile_avatar max is 2 MB
    const threeMbBuffer = Buffer.concat([VALID_PNG_BUFFER, Buffer.alloc(3 * 1024 * 1024)]);
    assert.throws(
      () =>
        validateBufferedUpload({
          buffer: threeMbBuffer,
          category: 'profile_avatar',
          originalName: 'huge-avatar.png',
          mimeType: 'image/png',
        }),
      /exceeds maximum limit/i
    );

    // digital_asset presign metadata max is 100 MB
    assert.throws(
      () =>
        validateUploadMetadata({
          category: 'digital_asset',
          originalName: 'bundle.zip',
          mimeType: 'application/zip',
          fileSize: 150 * 1024 * 1024,
        }),
      /exceeds maximum limit/i
    );
  });

  test('Unauthorized upload rejection (missing auth -> 401, non-admin digital asset -> 403)', async () => {
    const fd1 = new FormData();
    fd1.append('category', 'profile_avatar');
    fd1.append('file', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'avatar.png');
    const unauthRes = await requestMultipart('/api/storage/upload', fd1);
    assert.equal(unauthRes.status, 401);

    const buyerId = makeObjectId();
    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'buyer-uid',
      email: 'buyer@example.com',
      email_verified: true,
    }));
    const restoreUser = stubMethod(User, 'findOne', async () => ({
      _id: buyerId,
      firebaseUid: 'buyer-uid',
      email: 'buyer@example.com',
      role: 'user',
      isVerified: true,
    }));

    try {
      const fd2 = new FormData();
      fd2.append('category', 'digital_asset');
      fd2.append('file', new Blob([VALID_ZIP_BUFFER], { type: 'application/zip' }), 'kit.zip');
      const forbiddenRes = await requestMultipart('/api/storage/upload', fd2, {
        Authorization: 'Bearer buyer-token',
      });
      assert.equal(forbiddenRes.status, 403);

      const presignForbidden = await requestJson('/api/storage/presign-upload', {
        method: 'POST',
        headers: { Authorization: 'Bearer buyer-token' },
        body: {
          category: 'product_image',
          originalName: 'hero.png',
          mimeType: 'image/png',
          fileSize: 2048,
        },
      });
      assert.equal(presignForbidden.status, 403);
    } finally {
      restoreVerify();
      restoreUser();
    }
  });

  test('Admin digital asset upload rolls back R2 object if MongoDB persistence fails', async () => {
    const adminId = makeObjectId();
    const productId = makeObjectId();

    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'admin-uid',
      email: 'admin@streamkart.in',
      email_verified: true,
    }));
    const restoreUser = stubMethod(User, 'findOne', async () => ({
      _id: adminId,
      firebaseUid: 'admin-uid',
      email: 'admin@streamkart.in',
      role: 'admin',
      isVerified: true,
    }));
    const restoreProd = stubMethod(Product, 'findById', () => ({
      select: () => ({ lean: async () => ({ _id: productId }) }),
    }));
    const restoreAssetCreate = stubMethod(DigitalAsset, 'create', async () => {
      throw new Error('Simulated DB failure');
    });

    const beforeKeys = mockR2Objects.size;
    try {
      const fd = new FormData();
      fd.append('productId', productId.toString());
      fd.append('file', new Blob([VALID_ZIP_BUFFER], { type: 'application/zip' }), 'template.zip');
      const res = await requestMultipart('/api/assets/upload', fd, {
        Authorization: 'Bearer admin-token',
      });
      assert.equal(res.status, 500);
      // Verify orphaned R2 object was cleaned up via deleteFile rollback
      assert.equal(mockR2Objects.size, beforeKeys);
    } finally {
      restoreVerify();
      restoreUser();
      restoreProd();
      restoreAssetCreate();
    }
  });

  test('Unauthorized digital download rejection: other buyer, unpaid order, expired entitlement, download limit reached', async () => {
    const ownerId = makeObjectId();
    const attackerId = makeObjectId();
    const productId = makeObjectId();
    const orderId = makeObjectId();
    const assetId = makeObjectId();

    // Seed mock R2 object
    const uploaded = await uploadFile({
      buffer: VALID_ZIP_BUFFER,
      originalName: 'secret-source.zip',
      mimeType: 'application/zip',
      category: 'digital_asset',
      entityId: productId.toString(),
    });

    let currentOrder: any = {
      _id: orderId,
      user: ownerId,
      product: productId,
      paymentStatus: 'payment_verified',
      orderStatus: 'placed',
      deliveryAssets: [],
    };
    let currentEntitlement: any = {
      _id: makeObjectId(),
      user: ownerId,
      order: orderId,
      product: productId,
      purchaseOption: '1_week',
      status: 'active',
      expiresAt: new Date(Date.now() + 86400000),
      maxDownloads: 2,
      downloadsUsed: 0,
      assets: [assetId],
    };

    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async (tok: string) => ({
      uid: tok === 'attacker-token' ? 'attacker-uid' : 'owner-uid',
      email: tok === 'attacker-token' ? 'attacker@example.com' : 'owner@example.com',
      email_verified: true,
    }));
    const restoreUser = stubMethod(User, 'findOne', async (q: any) => {
      if (q?.firebaseUid === 'attacker-uid') {
        return { _id: attackerId, firebaseUid: 'attacker-uid', role: 'user', isVerified: true };
      }
      return { _id: ownerId, firebaseUid: 'owner-uid', role: 'user', isVerified: true };
    });
    const restoreOrderFind = stubMethod(Order, 'findById', () => ({
      lean: async () => currentOrder,
    }));
    const restoreEntFind = stubMethod(OrderEntitlement, 'findOne', () => ({
      lean: async () => currentEntitlement,
    }));
    const restoreAssetFind = stubMethod(DigitalAsset, 'find', () => ({
      lean: async () => [{ _id: assetId, originalFilename: 'secret-source.zip', mimeType: 'application/zip', isActive: true }],
    }));
    const restoreAssetById = stubMethod(DigitalAsset, 'findById', () => ({
      select: () => ({
        lean: async () => ({
          _id: assetId,
          originalFilename: 'secret-source.zip',
          mimeType: 'application/zip',
          fileSize: VALID_ZIP_BUFFER.length,
          isActive: true,
          privateObjectKey: uploaded.objectKey,
        }),
      }),
    }));
    const restoreEntInc = stubMethod(OrderEntitlement, 'findOneAndUpdate', async () => null);

    try {
      // 1. Different user cannot download owner's order
      const attackerRes = await requestJson(`/api/orders/${orderId}/download`, {
        headers: { Authorization: 'Bearer attacker-token' },
      });
      assert.equal(attackerRes.status, 403);

      // 2. Unpaid order denied
      currentOrder = { ...currentOrder, paymentStatus: 'pending' };
      const unpaidRes = await requestJson(`/api/orders/${orderId}/download`, {
        headers: { Authorization: 'Bearer owner-token' },
      });
      assert.equal(unpaidRes.status, 403);

      // 3. Expired entitlement denied
      currentOrder = { ...currentOrder, paymentStatus: 'payment_verified' };
      currentEntitlement = { ...currentEntitlement, expiresAt: new Date(Date.now() - 10000) };
      const expiredRes = await requestJson(`/api/orders/${orderId}/download`, {
        headers: { Authorization: 'Bearer owner-token' },
      });
      assert.equal(expiredRes.status, 403);

      // 4. Max downloads reached denied
      currentEntitlement = { ...currentEntitlement, expiresAt: new Date(Date.now() + 86400000), downloadsUsed: 2 };
      const limitRes = await requestJson(`/api/orders/${orderId}/download`, {
        headers: { Authorization: 'Bearer owner-token' },
      });
      assert.equal(limitRes.status, 403);
      assert.match(limitRes.body.message, /limit/i);
    } finally {
      await deleteFile(uploaded.objectKey).catch(() => {});
      restoreVerify();
      restoreUser();
      restoreOrderFind();
      restoreEntFind();
      restoreAssetFind();
      restoreAssetById();
      restoreEntInc();
    }
  });

  test('Verified buyer receives time-limited presigned download URL without exposing privateObjectKey', async () => {
    const ownerId = makeObjectId();
    const productId = makeObjectId();
    const orderId = makeObjectId();
    const assetId = makeObjectId();

    const uploaded = await uploadFile({
      buffer: VALID_ZIP_BUFFER,
      originalName: 'verified-pack.zip',
      mimeType: 'application/zip',
      category: 'digital_asset',
      entityId: productId.toString(),
    });

    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'owner-uid',
      email: 'owner@example.com',
      email_verified: true,
    }));
    const restoreUser = stubMethod(User, 'findOne', async () => ({
      _id: ownerId,
      firebaseUid: 'owner-uid',
      role: 'user',
      isVerified: true,
    }));
    const restoreOrderFind = stubMethod(Order, 'findById', () => ({
      lean: async () => ({
        _id: orderId,
        user: ownerId,
        product: productId,
        paymentStatus: 'payment_verified',
        orderStatus: 'placed',
        deliveryAssets: [],
      }),
    }));
    const restoreEntFind = stubMethod(OrderEntitlement, 'findOne', () => ({
      lean: async () => ({
        _id: makeObjectId(),
        user: ownerId,
        order: orderId,
        product: productId,
        purchaseOption: 'lifetime',
        status: 'active',
        expiresAt: null,
        maxDownloads: 5,
        downloadsUsed: 0,
        assets: [assetId],
      }),
    }));
    const restoreAssetFind = stubMethod(DigitalAsset, 'find', () => ({
      lean: async () => [{ _id: assetId, originalFilename: 'verified-pack.zip', mimeType: 'application/zip', isActive: true }],
    }));
    const restoreAssetById = stubMethod(DigitalAsset, 'findById', () => ({
      select: () => ({
        lean: async () => ({
          _id: assetId,
          originalFilename: 'verified-pack.zip',
          mimeType: 'application/zip',
          fileSize: VALID_ZIP_BUFFER.length,
          isActive: true,
          privateObjectKey: uploaded.objectKey,
        }),
      }),
    }));
    const restoreEntInc = stubMethod(OrderEntitlement, 'findOneAndUpdate', async () => ({
      _id: makeObjectId(),
      downloadsUsed: 1,
    }));

    try {
      const res = await requestJson(`/api/orders/${orderId}/download/${assetId}`, {
        headers: { Authorization: 'Bearer owner-token' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.match(res.body.data.downloadUrl, /op=get&expires=120/);
      assert.equal(res.body.data.expiresIn, 120);
      assert.equal(res.body.data.downloadsUsed, 1);
      assert.equal(res.body.data.privateObjectKey, undefined);
    } finally {
      await deleteFile(uploaded.objectKey).catch(() => {});
      restoreVerify();
      restoreUser();
      restoreOrderFind();
      restoreEntFind();
      restoreAssetFind();
      restoreAssetById();
      restoreEntInc();
    }
  });
});
