import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before, describe } from 'node:test';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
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

import app from '../app';
import { firebaseAuth } from '../config/firebase';
import { Bundle } from '../models/Bundle';
import { DigitalAsset } from '../models/DigitalAsset';
import { LicenseKey } from '../models/LicenseKey';
import { Order } from '../models/Order';
import { OrderEntitlement } from '../models/OrderEntitlement';
import { Product } from '../models/Product';
import { User } from '../models/User';
import {
  activateEntitlementsForOrder,
  activateOrderEntitlement,
  getEffectiveEntitlementStatus,
  revokeEntitlementsForOrderRefund,
} from '../services/entitlement.service';
import { setR2TestOverrides } from '../services/r2.service';
import { encryptLicenseKey, maskLicenseKey } from '../utils/crypto';
import { calculateEntitlementExpiry } from '../utils/d2c';
import { FileValidationError, validateSafeExternalUrl } from '../utils/fileValidation';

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

describe('Digital Delivery & Entitlement Lifecycle Suite', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setR2TestOverrides();
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  test('1-week, 1-month, and lifetime UTC expiry calculations and runtime expiry enforcement', () => {
    const startJan31 = new Date('2026-01-31T10:15:00.000Z');
    const weekExpiry = calculateEntitlementExpiry(startJan31, '1_week');
    const monthExpiry = calculateEntitlementExpiry(startJan31, '1_month');
    const lifetimeExpiry = calculateEntitlementExpiry(startJan31, 'lifetime');

    assert.equal(weekExpiry?.toISOString(), '2026-02-07T10:15:00.000Z');
    assert.equal(monthExpiry?.toISOString(), '2026-02-28T10:15:00.000Z');
    assert.equal(lifetimeExpiry, null);

    // Effective status turns 'expired' past UTC boundary and stays 'active' for lifetime
    const pastTime = new Date(Date.now() - 60_000);
    const futureTime = new Date(Date.now() + 60_000);
    assert.equal(getEffectiveEntitlementStatus({ status: 'active', expiresAt: pastTime }), 'expired');
    assert.equal(getEffectiveEntitlementStatus({ status: 'active', expiresAt: futureTime }), 'active');
    assert.equal(getEffectiveEntitlementStatus({ status: 'active', expiresAt: null }), 'active');
    assert.equal(getEffectiveEntitlementStatus({ status: 'refunded', expiresAt: futureTime }), 'refunded');
  });

  test('Successful R2 file download, unauthorized rejection, and expired/refunded blocking via /api/entitlements', async () => {
    const buyerId = makeObjectId();
    const attackerId = makeObjectId();
    const orderId = makeObjectId();
    const productId = makeObjectId();
    const entitlementId = makeObjectId();
    const assetId = makeObjectId();

    const entitlementDoc: any = {
      _id: entitlementId,
      user: buyerId,
      order: orderId,
      product: productId,
      purchaseOption: '1_month',
      deliveryType: 'file',
      startsAt: new Date('2026-03-01T00:00:00.000Z'),
      expiresAt: new Date('2099-04-01T00:00:00.000Z'),
      status: 'active',
      maxDownloads: 2,
      downloadsUsed: 0,
      assets: [assetId],
    };

    const orderDoc: any = {
      _id: orderId,
      user: buyerId,
      product: productId,
      paymentStatus: 'payment_verified',
      orderStatus: 'placed',
    };

    setR2TestOverrides({
      client: {
        send: async (cmd: any) => {
          if (cmd.constructor?.name === 'HeadObjectCommand') {
            return { ContentType: 'application/zip', ContentLength: 2048 };
          }
          return {};
        },
      },
      signUrl: async (_client, cmd: any, opts: { expiresIn: number }) =>
        `https://r2.signed.example/${encodeURIComponent(cmd.input.Key)}?exp=${opts.expiresIn}`,
    });

    let currentActor: 'buyer' | 'attacker' = 'buyer';

    const restores = [
      stubMethod(firebaseAuth, 'verifyIdToken', async () =>
        currentActor === 'buyer'
          ? { uid: 'uid-buyer', email: 'buyer@streamkart.in', email_verified: true }
          : { uid: 'uid-attacker', email: 'attacker@streamkart.in', email_verified: true }
      ),
      stubMethod(User, 'findOne', async () => {
        const userDoc: any = {
          _id: currentActor === 'buyer' ? buyerId : attackerId,
          firebaseUid: currentActor === 'buyer' ? 'uid-buyer' : 'uid-attacker',
          email: currentActor === 'buyer' ? 'buyer@streamkart.in' : 'attacker@streamkart.in',
          role: 'buyer',
          isBanned: false,
          save: async () => userDoc,
        };
        return userDoc;
      }),
      stubMethod(OrderEntitlement, 'findById', () => ({
        lean: async () => entitlementDoc,
      })),
      stubMethod(OrderEntitlement, 'findOneAndUpdate', async () => {
        if (entitlementDoc.downloadsUsed >= entitlementDoc.maxDownloads) return null;
        entitlementDoc.downloadsUsed += 1;
        return entitlementDoc;
      }),
      stubMethod(Order, 'findById', () => ({
        lean: async () => orderDoc,
      })),
      stubMethod(DigitalAsset, 'find', () => ({
        lean: async () => [
          {
            _id: assetId,
            assetType: 'file',
            originalFilename: 'saas-starter.zip',
            mimeType: 'application/zip',
            fileSize: 2048,
            isActive: true,
          },
        ],
      })),
      stubMethod(DigitalAsset, 'findById', () => ({
        select: () => ({
          lean: async () => ({
            _id: assetId,
            assetType: 'file',
            privateObjectKey: 'private/products/test/saas-starter.zip',
            originalFilename: 'saas-starter.zip',
            mimeType: 'application/zip',
            fileSize: 2048,
            isActive: true,
          }),
        }),
      })),
    ];

    try {
      // Unauthenticated rejected
      const unauth = await requestJson(`/api/entitlements/${entitlementId}/download`);
      assert.equal(unauth.status, 401);

      // Different user rejected
      currentActor = 'attacker';
      const otherBuyer = await requestJson(`/api/entitlements/${entitlementId}/download`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(otherBuyer.status, 403);

      // Verified buyer receives presigned URL without privateObjectKey exposed
      currentActor = 'buyer';
      const ok = await requestJson(`/api/entitlements/${entitlementId}/download/${assetId}`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(ok.status, 200);
      assert.ok(ok.body.data.downloadUrl.startsWith('https://r2.signed.example/'));
      assert.equal(ok.body.data.downloadsUsed, 1);
      assert.equal(ok.body.data.privateObjectKey, undefined);

      // Expired access rejected
      entitlementDoc.expiresAt = new Date('2020-01-01T00:00:00.000Z');
      const expiredRes = await requestJson(`/api/entitlements/${entitlementId}/download`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(expiredRes.status, 403);

      // Refunded entitlement rejected
      entitlementDoc.expiresAt = null;
      entitlementDoc.status = 'refunded';
      const refundedRes = await requestJson(`/api/entitlements/${entitlementId}/download`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(refundedRes.status, 403);
    } finally {
      restores.forEach((fn) => fn());
    }
  });

  test('License key allocation, concurrent duplicate prevention, buyer key reveal, hosted link validation, and refund revocation', async () => {
    const buyerId = makeObjectId();
    const attackerId = makeObjectId();
    const orderId = makeObjectId();
    const productLicenseId = makeObjectId();
    const productHostedId = makeObjectId();
    const entLicenseId = makeObjectId();
    const entHostedId = makeObjectId();
    const keyDocId = makeObjectId();
    const rawKey = 'SKPRO-LIVE-9988-7766';
    const encrypted = encryptLicenseKey(rawKey);

    // Unsafe URLs rejected
    assert.throws(() => validateSafeExternalUrl('javascript:alert(1)'), FileValidationError);
    assert.throws(() => validateSafeExternalUrl('http://localhost:5000/secret'), FileValidationError);
    assert.equal(
      validateSafeExternalUrl('https://portal.streamkart.in/workspace/abc'),
      'https://portal.streamkart.in/workspace/abc'
    );

    // Schema select:false guarantees privateExternalUrl & accessInstructions never leak in public queries
    assert.equal((DigitalAsset.schema.path('privateExternalUrl') as any).options.select, false);
    assert.equal((DigitalAsset.schema.path('accessInstructions') as any).options.select, false);

    // Concurrent activation on the same (order, product) allocates license key only once
    const concurrentStore: any[] = [];
    let keyStatus: 'available' | 'assigned' | 'revoked' = 'available';
    let allocationAttempts = 0;

    const concurrencyRestores = [
      stubMethod(OrderEntitlement, 'findOne', async (filter: any) =>
        concurrentStore.find(
          (e) =>
            e.order.toString() === filter.order.toString() &&
            e.product.toString() === filter.product.toString()
        ) || null
      ),
      stubMethod(DigitalAsset, 'find', () => ({
        select: () => ({ lean: async () => [] }),
      })),
      stubMethod(LicenseKey, 'findOneAndUpdate', async () => {
        if (keyStatus !== 'available') {
          return null;
        }
        allocationAttempts += 1;
        keyStatus = 'assigned';
        return { _id: keyDocId, status: 'assigned' };
      }),
      stubMethod(OrderEntitlement, 'create', async (doc: any) => {
        const already = concurrentStore.find(
          (e) =>
            e.order.toString() === doc.order.toString() &&
            e.product.toString() === doc.product.toString()
        );
        if (already) {
          const err: any = new Error('Duplicate key');
          err.code = 11000;
          throw err;
        }
        concurrentStore.push(doc);
        return doc;
      }),
    ];

    try {
      const params = {
        order: { _id: orderId, user: buyerId, paymentStatus: 'payment_verified', orderStatus: 'placed' },
        product: { _id: productLicenseId },
        purchaseOption: 'lifetime' as const,
        deliveryType: 'license' as const,
        activatedBy: 'payment_verification' as const,
      };
      const [r1, r2] = await Promise.all([
        activateOrderEntitlement(params),
        activateOrderEntitlement(params),
      ]);
      assert.equal(concurrentStore.length, 1);
      assert.equal(allocationAttempts, 1);
      assert.equal(r1.entitlement.licenseKey?.toString(), keyDocId.toString());
      assert.equal(r2.entitlement.licenseKey?.toString(), keyDocId.toString());
    } finally {
      concurrencyRestores.forEach((fn) => fn());
    }

    // API reveal tests for license & hosted_link + refund revocation
    const entLicenseDoc: any = {
      _id: entLicenseId,
      user: buyerId,
      order: orderId,
      product: productLicenseId,
      purchaseOption: 'lifetime',
      deliveryType: 'license',
      startsAt: new Date(),
      expiresAt: null,
      status: 'active',
      licenseKey: keyDocId,
      assets: [],
    };
    const entHostedDoc: any = {
      _id: entHostedId,
      user: buyerId,
      order: orderId,
      product: productHostedId,
      purchaseOption: '1_month',
      deliveryType: 'hosted_link',
      startsAt: new Date(),
      expiresAt: new Date('2099-01-01T00:00:00.000Z'),
      status: 'active',
      assets: [makeObjectId()],
    };
    const orderDoc: any = {
      _id: orderId,
      user: buyerId,
      paymentStatus: 'payment_verified',
      orderStatus: 'placed',
    };
    let currentKeyStatus: 'assigned' | 'revoked' = 'assigned';
    let actor: 'buyer' | 'attacker' = 'buyer';

    const apiRestores = [
      stubMethod(firebaseAuth, 'verifyIdToken', async () =>
        actor === 'buyer'
          ? { uid: 'uid-lic-buyer', email: 'buyer@streamkart.in', email_verified: true }
          : { uid: 'uid-lic-attacker', email: 'other@streamkart.in', email_verified: true }
      ),
      stubMethod(User, 'findOne', async () => {
        const userDoc: any = {
          _id: actor === 'buyer' ? buyerId : attackerId,
          firebaseUid: actor === 'buyer' ? 'uid-lic-buyer' : 'uid-lic-attacker',
          email: actor === 'buyer' ? 'buyer@streamkart.in' : 'other@streamkart.in',
          role: 'buyer',
          isBanned: false,
          save: async () => userDoc,
        };
        return userDoc;
      }),
      stubMethod(OrderEntitlement, 'findById', (id: any) => ({
        lean: async () =>
          id?.toString() === entLicenseId.toString()
            ? entLicenseDoc
            : id?.toString() === entHostedId.toString()
            ? entHostedDoc
            : null,
      })),
      stubMethod(OrderEntitlement, 'updateMany', async () => {
        entLicenseDoc.status = 'refunded';
        entHostedDoc.status = 'refunded';
        return { modifiedCount: 2 };
      }),
      stubMethod(Order, 'findById', () => ({
        lean: async () => orderDoc,
      })),
      stubMethod(LicenseKey, 'findOne', (filter: any) => ({
        select: () => ({
          lean: async () =>
            currentKeyStatus === 'assigned' && filter.assignedTo?.toString() === buyerId.toString()
              ? {
                  _id: keyDocId,
                  encryptedKey: encrypted,
                  keyLast4: maskLicenseKey(rawKey),
                  status: 'assigned',
                  assignedAt: new Date(),
                }
              : null,
        }),
      })),
      stubMethod(LicenseKey, 'updateMany', async () => {
        currentKeyStatus = 'revoked';
        return { modifiedCount: 1 };
      }),
      stubMethod(DigitalAsset, 'find', () => ({
        select: () => ({
          lean: async () => [
            {
              _id: entHostedDoc.assets[0],
              assetType: 'hosted_link',
              privateExternalUrl: 'https://notion.so/streamkart-course-hub',
              accessInstructions: 'Use your verified StreamKart email to view.',
              version: '2.0.0',
              isActive: true,
            },
          ],
        }),
      })),
    ];

    try {
      // Attacker cannot reveal buyer license key or hosted link
      actor = 'attacker';
      const stolenKeyRes = await requestJson(`/api/entitlements/${entLicenseId}/license`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(stolenKeyRes.status, 403);

      const stolenLinkRes = await requestJson(`/api/entitlements/${entHostedId}/hosted-link`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(stolenLinkRes.status, 403);

      // Verified owner receives decrypted key and hosted URL + instructions
      actor = 'buyer';
      const keyRes = await requestJson(`/api/entitlements/${entLicenseId}/license`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(keyRes.status, 200);
      assert.equal(keyRes.body.data.licenseKey, rawKey);

      const linkRes = await requestJson(`/api/entitlements/${entHostedId}/hosted-link`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(linkRes.status, 200);
      assert.equal(linkRes.body.data.url, 'https://notion.so/streamkart-course-hub');
      assert.equal(
        linkRes.body.data.instructions,
        'Use your verified StreamKart email to view.'
      );

      // Refund revokes both entitlements and license key cleanly
      const revokedCount = await revokeEntitlementsForOrderRefund(orderId, makeObjectId(), 'Customer refunded');
      assert.equal(revokedCount, 2);
      assert.equal(currentKeyStatus, 'revoked');

      const postRefundKeyRes = await requestJson(`/api/entitlements/${entLicenseId}/license`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(postRefundKeyRes.status, 403);

      const postRefundLinkRes = await requestJson(`/api/entitlements/${entHostedId}/hosted-link`, {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(postRefundLinkRes.status, 403);
    } finally {
      apiRestores.forEach((fn) => fn());
    }
  });

  test('D2C bundle partial fulfilment recovery & Buyer Dashboard /api/entitlements/me response', async () => {
    const buyerId = makeObjectId();
    const orderId = makeObjectId();
    const bundleId = makeObjectId();
    const p1Id = makeObjectId();
    const p2Id = makeObjectId();

    let keyInStock = false;
    const store: any[] = [];

    const restores = [
      stubMethod(Bundle, 'findById', () => ({
        select: () => ({
          lean: async () => ({
            _id: bundleId,
            includedProducts: [{ product: p1Id }, { product: p2Id }],
          }),
        }),
      })),
      stubMethod(Product, 'findById', (id: any) => ({
        lean: async () =>
          id?.toString() === p1Id.toString()
            ? {
                _id: p1Id,
                title: 'Figma Kit',
                purchaseOptions: [
                  { durationType: '1_month', price: 299, enabled: true, deliveryType: 'file', accessRules: {} },
                ],
              }
            : {
                _id: p2Id,
                title: 'IDE Plugin Key',
                purchaseOptions: [
                  { durationType: '1_month', price: 499, enabled: true, deliveryType: 'license', accessRules: {} },
                ],
              },
      })),
      stubMethod(DigitalAsset, 'find', () => ({
        select: () => ({ lean: async () => [] }),
      })),
      stubMethod(LicenseKey, 'findOneAndUpdate', async () => {
        if (!keyInStock) return null;
        return { _id: makeObjectId(), status: 'assigned' };
      }),
      stubMethod(OrderEntitlement, 'findOne', async (filter: any) =>
        store.find(
          (e) =>
            e.order.toString() === filter.order.toString() &&
            e.product.toString() === filter.product.toString()
        ) || null
      ),
      stubMethod(OrderEntitlement, 'create', async (doc: any) => {
        const record = { ...doc, _id: doc._id || makeObjectId() };
        store.push(record);
        return record;
      }),
      stubMethod(OrderEntitlement, 'findByIdAndUpdate', async (id: any, update: any) => {
        const idx = store.findIndex((e) => e._id?.toString() === id?.toString());
        if (idx < 0) return null;
        store[idx] = { ...store[idx], ...update.$set };
        return store[idx];
      }),
    ];

    try {
      const orderStub = {
        _id: orderId,
        user: buyerId,
        bundle: bundleId,
        orderType: 'bundle',
        selectedDuration: '1_month' as const,
        paymentStatus: 'payment_verified',
        orderStatus: 'placed',
      };

      // Initial fulfilment: p1 activates immediately; p2 stages 'pending' due to out-of-stock license key
      const firstPass = await activateEntitlementsForOrder(orderStub, 'payment_verification');
      assert.equal(firstPass.length, 2);
      assert.equal(store[0].status, 'active');
      assert.equal(store[1].status, 'pending');

      // Restock key & retry -> upgrades pending p2 to active without duplicating p1
      keyInStock = true;
      const secondPass = await activateEntitlementsForOrder(orderStub, 'admin_grant', makeObjectId());
      assert.equal(secondPass.length, 2);
      assert.equal(store.length, 2);
      assert.equal(store[0].status, 'active');
      assert.equal(store[1].status, 'active');
    } finally {
      restores.forEach((fn) => fn());
    }

    // Verify Buyer Dashboard GET /api/entitlements/me
    const libRestores = [
      stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
        uid: 'uid-lib-buyer',
        email: 'lib@streamkart.in',
        email_verified: true,
      })),
      stubMethod(User, 'findOne', async () => {
        const u: any = {
          _id: buyerId,
          firebaseUid: 'uid-lib-buyer',
          email: 'lib@streamkart.in',
          role: 'buyer',
          isBanned: false,
          save: async () => u,
        };
        return u;
      }),
      stubMethod(OrderEntitlement, 'find', () => {
        const chain: any = {
          populate: () => chain,
          sort: () => chain,
          lean: async () => [
            {
              _id: makeObjectId(),
              user: buyerId,
              order: { _id: orderId, amount: 798, currency: 'INR', paymentStatus: 'payment_verified', orderStatus: 'placed' },
              product: { _id: p1Id, title: 'Figma Kit', images: ['https://cdn.streamkart.in/figma.png'] },
              bundle: { _id: bundleId, title: 'Creator Bundle' },
              purchaseOption: '1_month',
              deliveryType: 'file',
              startsAt: new Date('2026-04-01T00:00:00.000Z'),
              expiresAt: new Date('2099-05-01T00:00:00.000Z'),
              status: 'active',
              downloadsUsed: 1,
              maxDownloads: 5,
              assets: [{ _id: makeObjectId(), assetType: 'file', originalFilename: 'figma-kit.zip', isActive: true }],
            },
            {
              _id: makeObjectId(),
              user: buyerId,
              order: { _id: orderId, amount: 798, currency: 'INR', paymentStatus: 'payment_verified', orderStatus: 'placed' },
              product: { _id: p2Id, title: 'Expired Pass', images: [] },
              purchaseOption: '1_week',
              deliveryType: 'license',
              startsAt: new Date('2025-01-01T00:00:00.000Z'),
              expiresAt: new Date('2025-01-08T00:00:00.000Z'),
              status: 'active',
              licenseKey: { keyLast4: '****-8821', status: 'assigned' },
              assets: [],
            },
          ],
        };
        return chain;
      }),
    ];

    try {
      const libRes = await requestJson('/api/entitlements/me?status=expired', {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(libRes.status, 200);
      assert.equal(libRes.body.data.length, 1);
      assert.equal(libRes.body.data[0].effectiveStatus, 'expired');
      assert.equal(libRes.body.data[0].isExpired, true);
      assert.equal(libRes.body.data[0].licenseSummary.keyLast4, '****-8821');
      assert.equal(libRes.body.data[0].licenseKey, undefined);

      const allRes = await requestJson('/api/entitlements/me', {
        headers: { Authorization: 'Bearer token' },
      });
      assert.equal(allRes.status, 200);
      assert.equal(allRes.body.data.length, 2);
      assert.equal(allRes.body.data[0].effectiveStatus, 'active');
      assert.equal(allRes.body.data[0].bundle.title, 'Creator Bundle');
    } finally {
      libRestores.forEach((fn) => fn());
    }
  });
});
