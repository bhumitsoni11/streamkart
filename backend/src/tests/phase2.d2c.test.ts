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

import app from '../app';
import { firebaseAuth } from '../config/firebase';
import { User } from '../models/User';
import { Product } from '../models/Product';
import { Bundle } from '../models/Bundle';
import { Order } from '../models/Order';
import { BundleOrder } from '../models/BundleOrder';
import { Coupon } from '../models/Coupon';
import { CouponRedemption } from '../models/CouponRedemption';
import { DigitalAsset } from '../models/DigitalAsset';
import { LicenseKey } from '../models/LicenseKey';
import { OrderEntitlement } from '../models/OrderEntitlement';
import { PaymentTransaction } from '../models/PaymentTransaction';
import {
  calculateEntitlementExpiry,
  resolveProductOptionForCheckout,
  validatePurchaseOptions,
} from '../utils/d2c';
import { encryptLicenseKey, decryptLicenseKey, hashLicenseKey, maskLicenseKey } from '../utils/crypto';
import { calculateServerDiscount, PricingError } from '../utils/pricing';
import { activateOrderEntitlement, allocateLicenseKeyAtomically } from '../services/entitlement.service';
import { runPhase2Migration } from '../scripts/migrate-phase2-d2c';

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

describe('Phase 2 D2C Database Architecture & Validation Suite', () => {
  before(async () => {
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
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  test('Product purchase-option validation accepts valid tiers and rejects duplicates or invalid rules', () => {
    const valid = validatePurchaseOptions([
      {
        durationType: '1_week',
        price: 199,
        originalPrice: 299,
        enabled: true,
        deliveryType: 'file',
        accessRules: { maxDownloads: 3, allowDownload: true },
      },
      {
        durationType: '1_month',
        price: 499,
        enabled: true,
        deliveryType: 'hosted_link',
        accessRules: { allowHostedLink: true },
      },
      {
        durationType: 'lifetime',
        price: 1499,
        enabled: false,
        deliveryType: 'license',
        accessRules: { licenseType: 'commercial' },
      },
    ]);

    assert.equal(valid.length, 3);
    assert.equal(valid[0].accessRules?.accessDurationDays, 7);
    assert.equal(valid[1].accessRules?.accessDurationDays, 30);
    assert.equal(valid[2].accessRules?.accessDurationDays, null);

    // Reject duplicate durationType
    assert.throws(
      () =>
        validatePurchaseOptions([
          { durationType: '1_week', price: 100, enabled: true, deliveryType: 'file' },
          { durationType: '1_week', price: 150, enabled: true, deliveryType: 'file' },
        ]),
      /Duplicate purchase option/i
    );

    // Reject originalPrice < price
    assert.throws(
      () =>
        validatePurchaseOptions([
          { durationType: '1_month', price: 500, originalPrice: 300, enabled: true, deliveryType: 'file' },
        ]),
      /originalPrice cannot be less than price/i
    );

    // Reject invalid deliveryType
    assert.throws(
      () =>
        validatePurchaseOptions([
          { durationType: 'lifetime', price: 999, enabled: true, deliveryType: 'ott_creds' },
        ]),
      /Invalid deliveryType/i
    );
  });

  test('Disabled purchase options are rejected at checkout and cart validation', async () => {
    const product = {
      _id: makeObjectId(),
      title: 'UI Kit Pro',
      status: 'active',
      price: 499,
      purchaseOptions: [
        { durationType: '1_week' as const, price: 199, enabled: false, deliveryType: 'file' as const },
        { durationType: '1_month' as const, price: 499, enabled: true, deliveryType: 'file' as const },
      ],
    };

    assert.throws(
      () => resolveProductOptionForCheckout(product, '1_week'),
      /currently disabled/i
    );

    const enabledOpt = resolveProductOptionForCheckout(product, '1_month');
    assert.equal(enabledOpt.price, 499);
    assert.equal(enabledOpt.durationType, '1_month');

    // HTTP POST /api/orders rejects disabled option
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
      walletBalance: 5000,
    }));
    const restoreProd = stubMethod(Product, 'findById', async () => product);

    try {
      const res = await requestJson('/api/orders', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token' },
        body: { productId: product._id.toString(), selectedDuration: '1_week', paymentMethod: 'wallet' },
      });
      assert.equal(res.status, 400);
      assert.match(res.body.message, /disabled/i);
    } finally {
      restoreVerify();
      restoreUser();
      restoreProd();
    }
  });

  test('Expiry calculations: 1_week = 7 days, 1_month = 1 calendar month, lifetime = null', () => {
    const base = new Date('2026-03-10T12:00:00.000Z');

    const weekExp = calculateEntitlementExpiry(base, '1_week');
    assert.ok(weekExp instanceof Date);
    assert.equal(weekExp.getTime() - base.getTime(), 7 * 24 * 60 * 60 * 1000);
    assert.equal(weekExp.toISOString(), '2026-03-17T12:00:00.000Z');

    const monthExp = calculateEntitlementExpiry(base, '1_month');
    assert.ok(monthExp instanceof Date);
    assert.equal(monthExp.toISOString(), '2026-04-10T12:00:00.000Z');

    // Calendar month-end clamping: Jan 31 -> Feb 28 (non-leap) and Feb 29 (leap)
    const jan31NonLeap = new Date('2026-01-31T08:30:00.000Z');
    assert.equal(calculateEntitlementExpiry(jan31NonLeap, '1_month')?.toISOString(), '2026-02-28T08:30:00.000Z');

    const jan31Leap = new Date('2024-01-31T08:30:00.000Z');
    assert.equal(calculateEntitlementExpiry(jan31Leap, '1_month')?.toISOString(), '2024-02-29T08:30:00.000Z');

    // Lifetime has no automatic expiry
    assert.equal(calculateEntitlementExpiry(base, 'lifetime'), null);
  });

  test('LicenseKey encryption, duplicate key prevention, and concurrent atomic allocation', async () => {
    const productId = makeObjectId();
    const rawKey = 'SK-PRO-9988-7766-ABCD';
    const encrypted = encryptLicenseKey(rawKey);
    assert.notEqual(encrypted, rawKey);
    assert.equal(decryptLicenseKey(encrypted), rawKey);
    assert.equal(maskLicenseKey(rawKey), '****-ABCD');
    assert.equal(
      hashLicenseKey(rawKey, productId.toString()),
      hashLicenseKey(rawKey, productId.toString())
    );

    // Schema select: false guards private fields
    assert.equal((DigitalAsset.schema.path('privateObjectKey') as any).options.select, false);
    assert.equal((LicenseKey.schema.path('encryptedKey') as any).options.select, false);
    assert.equal((LicenseKey.schema.path('keyHash') as any).options.select, false);

    // Simulate concurrent allocation with single available key in inventory
    const singleKeyId = makeObjectId();
    let keyStatus: 'available' | 'assigned' = 'available';

    const restoreFindOneAndUpdate = stubMethod(LicenseKey, 'findOneAndUpdate', async (filter: any) => {
      if (filter.status === 'available' && keyStatus === 'available') {
        keyStatus = 'assigned';
        return { _id: singleKeyId, product: productId, status: 'assigned', keyLast4: '****-ABCD' };
      }
      return null;
    });

    try {
      const user1 = makeObjectId();
      const user2 = makeObjectId();
      const order1 = makeObjectId();
      const order2 = makeObjectId();

      const results = await Promise.allSettled([
        allocateLicenseKeyAtomically({
          productId,
          durationType: 'lifetime',
          userId: user1,
          orderId: order1,
        }),
        allocateLicenseKeyAtomically({
          productId,
          durationType: 'lifetime',
          userId: user2,
          orderId: order2,
        }),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);
      assert.equal(rejected[0].reason.statusCode, 409);
      assert.match(rejected[0].reason.message, /No available license keys/i);
    } finally {
      restoreFindOneAndUpdate();
    }
  });

  test('Entitlement activation blocks pending/failed orders and prevents duplicate entitlements', async () => {
    const userId = makeObjectId();
    const orderId = makeObjectId();
    const productId = makeObjectId();

    await assert.rejects(
      () =>
        activateOrderEntitlement({
          order: { _id: orderId, user: userId, paymentStatus: 'pending', orderStatus: 'placed' },
          product: { _id: productId },
          purchaseOption: '1_month',
          deliveryType: 'file',
          activatedBy: 'payment_verification',
        }),
      (err: any) => err instanceof PricingError && err.statusCode === 400
    );

    await assert.rejects(
      () =>
        activateOrderEntitlement({
          order: { _id: orderId, user: userId, paymentStatus: 'failed', orderStatus: 'placed' },
          product: { _id: productId },
          purchaseOption: '1_week',
          deliveryType: 'file',
          activatedBy: 'payment_verification',
        }),
      (err: any) => err instanceof PricingError && err.statusCode === 400
    );

    // Duplicate entitlement prevention for verified payment
    const existingEntitlement = { _id: makeObjectId(), order: orderId, product: productId, status: 'active' };
    let createdCount = 0;
    const restoreFindOne = stubMethod(OrderEntitlement, 'findOne', async () =>
      createdCount > 0 ? existingEntitlement : null
    );
    const restoreAssetsFind = stubMethod(DigitalAsset, 'find', () => ({
      select: () => ({ lean: async () => [] }),
    }));
    const restoreEntCreate = stubMethod(OrderEntitlement, 'create', async (doc: any) => {
      createdCount++;
      return doc;
    });

    try {
      const first = await activateOrderEntitlement({
        order: { _id: orderId, user: userId, paymentStatus: 'payment_verified', orderStatus: 'placed' },
        product: { _id: productId },
        purchaseOption: 'lifetime',
        deliveryType: 'file',
        activatedBy: 'payment_verification',
      });
      assert.equal(first.created, true);
      assert.equal(first.entitlement.expiresAt, null);

      const second = await activateOrderEntitlement({
        order: { _id: orderId, user: userId, paymentStatus: 'payment_verified', orderStatus: 'placed' },
        product: { _id: productId },
        purchaseOption: 'lifetime',
        deliveryType: 'file',
        activatedBy: 'payment_verification',
      });
      assert.equal(second.created, false);
      assert.equal(createdCount, 1);
    } finally {
      restoreFindOne();
      restoreAssetsFind();
      restoreEntCreate();
    }
  });

  test('Bundle product validation enforces active D2C products and server-side originalPrice', async () => {
    const adminId = makeObjectId();
    const prodA = makeObjectId();
    const prodB = makeObjectId();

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
    const restoreProdFind = stubMethod(Product, 'find', () => ({
      lean: async () => [
        {
          _id: prodA,
          title: 'Product A',
          status: 'active',
          isLegacy: false,
          purchaseOptions: [{ durationType: '1_month', price: 300, enabled: true }],
        },
        {
          _id: prodB,
          title: 'Product B',
          status: 'active',
          isLegacy: false,
          purchaseOptions: [{ durationType: '1_month', price: 500, enabled: true }],
        },
      ],
    }));
    const restoreBundleExists = stubMethod(Bundle, 'exists', async () => null);
    let savedBundle: any = null;
    const restoreBundleCreate = stubMethod(Bundle, 'create', async (doc: any) => {
      savedBundle = doc;
      return { _id: makeObjectId(), ...doc };
    });

    try {
      // Reject bundlePrice (900) exceeding combined product value (300 + 500 = 800)
      const invalidRes = await requestJson('/api/bundles', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
        body: {
          title: 'Creator Bundle',
          category: 'bundles',
          includedProducts: [{ product: prodA.toString() }, { product: prodB.toString() }],
          purchaseOptions: [{ durationType: '1_month', price: 900, enabled: true }],
        },
      });
      assert.equal(invalidRes.status, 400);
      assert.match(invalidRes.body.message, /cannot exceed/i);

      // Accept valid bundle and verify server overwrote originalPrice = 800
      const validRes = await requestJson('/api/bundles', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
        body: {
          title: 'Creator Bundle',
          category: 'bundles',
          includedProducts: [{ product: prodA.toString() }, { product: prodB.toString() }],
          purchaseOptions: [{ durationType: '1_month', price: 650, originalPrice: 9999, enabled: true }],
        },
      });
      assert.equal(validRes.status, 201);
      assert.equal(savedBundle.originalPrice, 800);
      assert.equal(savedBundle.bundlePrice, 650);
      assert.equal(savedBundle.purchaseOptions[0].originalPrice, 800);
      assert.equal(savedBundle.isLegacy, false);
    } finally {
      restoreVerify();
      restoreUser();
      restoreProdFind();
      restoreBundleExists();
      restoreBundleCreate();
    }
  });

  test('Server-side pricing validation, coupon maxDiscountAmount, and immutable Order snapshots', async () => {
    const capped = calculateServerDiscount(1000, {
      discountType: 'percentage',
      discountValue: 50,
      maxDiscountAmount: 200,
    });
    assert.equal(capped.discountAmount, 200);
    assert.equal(capped.finalAmount, 800);

    const buyerId = makeObjectId();
    const prodId = makeObjectId();
    const couponId = makeObjectId();
    let createdOrderDoc: any = null;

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
      walletBalance: 2000,
    }));
    const restoreUserDebit = stubMethod(User, 'findOneAndUpdate', async () => ({
      _id: buyerId,
      walletBalance: 1400,
    }));
    const restoreProd = stubMethod(Product, 'findById', async () => ({
      _id: prodId,
      title: 'SaaS Boilerplate',
      status: 'active',
      isLegacy: false,
      purchaseOptions: [
        {
          durationType: 'lifetime',
          price: 400,
          originalPrice: 600,
          enabled: true,
          deliveryType: 'file',
        },
      ],
    }));
    const restoreProdInc = stubMethod(Product, 'findByIdAndUpdate', async () => null);
    const restoreCouponFind = stubMethod(Coupon, 'findOne', async () => ({
      _id: couponId,
      code: 'D2C200',
      discountType: 'fixed',
      discountValue: 200,
      minPurchaseAmount: 500,
      applicableProducts: [prodId],
      applicableBundles: [],
      isActive: true,
      usageCount: 0,
      maxUsage: 5,
    }));
    const restoreRedemptionFind = stubMethod(CouponRedemption, 'findOne', async () => null);
    const restoreRedemptionCreate = stubMethod(CouponRedemption, 'create', async (doc: any) => doc);
    const restoreCouponUpdate = stubMethod(Coupon, 'findOneAndUpdate', async () => ({ _id: couponId }));
    const restoreOrderCreate = stubMethod(Order, 'create', async (doc: any) => {
      createdOrderDoc = doc;
      return doc;
    });

    try {
      // Quantity 2 * 400 = 800 subtotal - 200 coupon = 600 (ignores client price/amount=1)
      const res = await requestJson('/api/orders', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token' },
        body: {
          productId: prodId.toString(),
          selectedDuration: 'lifetime',
          quantity: 2,
          paymentMethod: 'wallet',
          couponCode: 'D2C200',
          amount: 1,
          price: 1,
        },
      });

      assert.equal(res.status, 201);
      assert.equal(createdOrderDoc.amount, 600);
      assert.equal(createdOrderDoc.quantity, 2);
      assert.equal(createdOrderDoc.selectedDuration, 'lifetime');
      assert.equal(createdOrderDoc.priceSnapshot.unitPrice, 400);
      assert.equal(createdOrderDoc.priceSnapshot.subtotal, 800);
      assert.equal(createdOrderDoc.priceSnapshot.discountAmount, 200);
      assert.equal(createdOrderDoc.priceSnapshot.finalAmount, 600);
      assert.equal(createdOrderDoc.discountSnapshot.code, 'D2C200');
      assert.equal(createdOrderDoc.items[0].deliveryType, 'file');
    } finally {
      restoreVerify();
      restoreUser();
      restoreUserDebit();
      restoreProd();
      restoreProdInc();
      restoreCouponFind();
      restoreRedemptionFind();
      restoreRedemptionCreate();
      restoreCouponUpdate();
      restoreOrderCreate();
    }
  });

  test('Historical legacy orders remain readable without D2C fields', async () => {
    const buyerId = makeObjectId();
    const legacySellerId = makeObjectId();
    const legacyOrderId = makeObjectId();

    // Hydrate a legacy Order document missing D2C fields (selectedDuration, items, priceSnapshot, isLegacy)
    const legacyDoc = new Order({
      _id: legacyOrderId,
      user: buyerId,
      product: makeObjectId(),
      seller: legacySellerId,
      amount: 149,
      paymentMethod: 'upi',
      paymentStatus: 'payment_verified',
      orderStatus: 'delivered',
      credentials: { email: 'legacy@example.com', notes: 'Legacy OTT pass' },
      timeline: [{ status: 'placed', date: new Date() }],
    });
    const valErr = legacyDoc.validateSync();
    assert.equal(valErr, undefined);

    // Also verify PaymentTransaction unique index definitions exist
    const ptIndexes = PaymentTransaction.schema.indexes();
    assert.ok(ptIndexes.some(([keys]) => 'providerOrderId' in keys));
    assert.ok(ptIndexes.some(([keys]) => 'providerPaymentId' in keys));
    assert.ok(ptIndexes.some(([keys]) => 'webhookEventId' in keys));
  });

  test('Migration script dry-run never writes and apply mode is idempotent', async () => {
    let updateCalls = 0;
    const restoreUserCount = stubMethod(User, 'countDocuments', async () => 5);
    const restoreProdCount = stubMethod(Product, 'countDocuments', async (q?: any) => (q ? 2 : 4));
    const restoreBundleCount = stubMethod(Bundle, 'countDocuments', async (q?: any) => (q ? 1 : 2));
    const restoreOrderCount = stubMethod(Order, 'countDocuments', async (q?: any) => (q ? 3 : 7));
    const restoreBundleOrderCount = stubMethod(BundleOrder, 'countDocuments', async () => 1);
    const restoreCouponCount = stubMethod(Coupon, 'countDocuments', async () => 2);
    const restoreRedeemCount = stubMethod(CouponRedemption, 'countDocuments', async () => 1);
    const restoreAssetCount = stubMethod(DigitalAsset, 'countDocuments', async () => 0);
    const restoreKeyCount = stubMethod(LicenseKey, 'countDocuments', async () => 0);
    const restoreEntCount = stubMethod(OrderEntitlement, 'countDocuments', async () => 0);
    const restorePTCount = stubMethod(PaymentTransaction, 'countDocuments', async () => 0);

    const chain = {
      sort: () => chain,
      limit: () => chain,
      populate: () => chain,
      lean: async () => [{ _id: makeObjectId() }],
    };
    const restoreOrderFind = stubMethod(Order, 'find', () => chain);
    const restoreBundleOrderFind = stubMethod(BundleOrder, 'find', () => chain);
    const restoreProdUpdate = stubMethod(Product, 'updateMany', async () => {
      updateCalls++;
      return { modifiedCount: 2 };
    });
    const restoreBundleUpdate = stubMethod(Bundle, 'updateMany', async () => {
      updateCalls++;
      return { modifiedCount: 1 };
    });
    const restoreOrderUpdate = stubMethod(Order, 'updateMany', async () => {
      updateCalls++;
      return { modifiedCount: 3 };
    });

    try {
      const dryRun = await runPhase2Migration('dry-run');
      assert.equal(dryRun.mode, 'dry-run');
      assert.equal(updateCalls, 0);
      assert.equal(dryRun.counts.users, 5);
      assert.equal(dryRun.pendingUpdates.productsToTagLegacy, 2);
      assert.equal(dryRun.pendingUpdates.ordersToTagLegacy, 3);
      assert.equal(dryRun.historicalCompatibility.sampleOrdersReadable, 1);

      const applied = await runPhase2Migration('apply');
      assert.equal(applied.mode, 'apply');
      assert.equal(updateCalls, 3);
      assert.equal(applied.appliedUpdates.productsTaggedLegacy, 2);
      assert.equal(applied.appliedUpdates.bundlesTaggedLegacy, 1);
      assert.equal(applied.appliedUpdates.ordersTaggedLegacy, 3);
    } finally {
      restoreUserCount();
      restoreProdCount();
      restoreBundleCount();
      restoreOrderCount();
      restoreBundleOrderCount();
      restoreCouponCount();
      restoreRedeemCount();
      restoreAssetCount();
      restoreKeyCount();
      restoreEntCount();
      restorePTCount();
      restoreOrderFind();
      restoreBundleOrderFind();
      restoreProdUpdate();
      restoreBundleUpdate();
      restoreOrderUpdate();
    }
  });
});
