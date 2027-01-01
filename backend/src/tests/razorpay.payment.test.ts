import crypto from 'crypto';
import http from 'node:http';
import assert from 'node:assert/strict';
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

import app from '../app';
import { firebaseAuth } from '../config/firebase';
import { Bundle } from '../models/Bundle';
import { Coupon } from '../models/Coupon';
import { CouponRedemption } from '../models/CouponRedemption';
import { DigitalAsset } from '../models/DigitalAsset';
import { LicenseKey } from '../models/LicenseKey';
import { Notification } from '../models/Notification';
import { Order } from '../models/Order';
import { OrderEntitlement } from '../models/OrderEntitlement';
import { PaymentTransaction } from '../models/PaymentTransaction';
import { Product } from '../models/Product';
import { User } from '../models/User';
import { setRazorpayTestOverrides } from '../services/razorpay.service';

let server: http.Server;
let baseUrl: string;

const TEST_KEY_ID = 'rzp_test_streamkart_unit';
const TEST_KEY_SECRET = 'streamkart_test_secret_123456';
const TEST_WEBHOOK_SECRET = 'streamkart_webhook_secret_654321';

const makeObjectId = () => new mongoose.Types.ObjectId();

const stubMethod = <T extends object, K extends keyof T>(obj: T, key: K, impl: any): (() => void) => {
  const original = obj[key];
  (obj as any)[key] = impl;
  return () => {
    (obj as any)[key] = original;
  };
};

const signCheckout = (orderId: string, paymentId: string) =>
  crypto.createHmac('sha256', TEST_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');

const signWebhookRaw = (rawBody: string) =>
  crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(Buffer.from(rawBody, 'utf8')).digest('hex');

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

const requestRawWebhook = async (rawPayload: string, headers: Record<string, string> = {}) => {
  const res = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: rawPayload,
  });
  const json = (await res.json()) as any;
  return { status: res.status, body: json };
};

describe('Razorpay Payment Engine Suite', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setRazorpayTestOverrides();
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  test('Order creation enforces server-side INR pricing, rejects wallet payment, and does not activate entitlements prematurely', async () => {
    const buyerId = makeObjectId();
    const productId = makeObjectId();

    const storedOrders: any[] = [];
    const storedTxs: any[] = [];
    let entitlementCreated = false;
    let rzpCreatePayload: any = null;

    setRazorpayTestOverrides({
      keyId: TEST_KEY_ID,
      keySecret: TEST_KEY_SECRET,
      webhookSecret: TEST_WEBHOOK_SECRET,
      client: {
        orders: {
          create: async (params) => {
            rzpCreatePayload = params;
            return { id: 'order_rzp_unit_001', amount: params.amount, currency: params.currency, receipt: params.receipt };
          },
        },
        payments: {
          fetch: async () => ({}),
          refund: async () => ({}),
        },
      },
    });

    const restores = [
      stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
        uid: 'buyer-rzp-1',
        email: 'buyer1@streamkart.in',
        email_verified: true,
      })),
      stubMethod(User, 'findOne', async () => {
        const userDoc: any = {
          _id: buyerId,
          firebaseUid: 'buyer-rzp-1',
          email: 'buyer1@streamkart.in',
          name: 'Buyer One',
          phone: '9999999999',
          role: 'buyer',
          isBanned: false,
          save: async () => userDoc,
        };
        return userDoc;
      }),
      stubMethod(Product, 'findById', async () => ({
        _id: productId,
        title: 'SaaS UI Kit Pro',
        status: 'active',
        isLegacy: false,
        purchaseOptions: [
          {
            durationType: '1_month',
            price: 499,
            originalPrice: 799,
            enabled: true,
            deliveryType: 'file',
            accessRules: { maxDownloads: 5, allowDownload: true },
          },
        ],
      })),
      stubMethod(Order, 'create', async (doc: any) => {
        const orderObj = {
          ...doc,
          save: async () => orderObj,
        };
        storedOrders.push(orderObj);
        return orderObj;
      }),
      stubMethod(PaymentTransaction, 'create', async (tx: any) => {
        storedTxs.push(tx);
        return tx;
      }),
      stubMethod(OrderEntitlement, 'create', async () => {
        entitlementCreated = true;
        return {};
      }),
    ];

    try {
      // Wallet reuse must be rejected under refund-only policy
      const walletAttempt = await requestJson('/api/payments/razorpay/create-order', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-buyer-token' },
        body: {
          productId: productId.toString(),
          selectedDuration: '1_month',
          paymentMethod: 'wallet',
        },
      });
      assert.equal(walletAttempt.status, 400);

      // Client tries to pass tampered amount=1 and cartTotal=1
      const res = await requestJson('/api/payments/razorpay/create-order', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-buyer-token' },
        body: {
          productId: productId.toString(),
          selectedDuration: '1_month',
          quantity: 2,
          amount: 1,
          cartTotal: 1,
        },
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.data.freeOrder, false);
      assert.equal(res.body.data.keyId, TEST_KEY_ID);
      assert.equal(res.body.data.amountInr, 998);
      assert.equal(res.body.data.amount, 99800); // paise
      assert.equal(res.body.data.currency, 'INR');
      assert.equal(res.body.data.razorpayOrderId, 'order_rzp_unit_001');
      assert.equal(rzpCreatePayload.amount, 99800);
      assert.equal(rzpCreatePayload.currency, 'INR');
      assert.equal(storedOrders[0].paymentStatus, 'pending');
      assert.equal(storedOrders[0].priceSnapshot.finalAmount, 998);
      assert.equal(storedTxs[0].status, 'created');
      assert.equal(entitlementCreated, false);
    } finally {
      restores.forEach((fn) => fn());
    }
  });

  test('Individual product + D2C bundle signature verification activates file, license, and hosted_link entitlements & rejects invalid signatures or duplicate verifies', async () => {
    const buyerId = makeObjectId();
    const bundleId = makeObjectId();
    const prodFileId = makeObjectId();
    const prodLicenseId = makeObjectId();
    const prodLinkId = makeObjectId();
    const orderId = makeObjectId();
    const licenseKeyId = makeObjectId();
    const assetFileId = makeObjectId();
    const rzpOrderId = 'order_rzp_bundle_002';
    const rzpPaymentId = 'pay_rzp_bundle_999';

    let orderState: any = {
      _id: orderId,
      user: buyerId,
      bundle: bundleId,
      orderType: 'bundle',
      selectedDuration: 'lifetime',
      quantity: 1,
      currency: 'INR',
      items: [
        {
          bundle: bundleId,
          titleSnapshot: 'Creator All-In-One Bundle',
          durationType: 'lifetime',
          deliveryType: 'external_access',
          quantity: 1,
          unitPriceSnapshot: 1499,
        },
      ],
      amount: 1499,
      paymentMethod: 'razorpay',
      paymentStatus: 'pending',
      orderStatus: 'placed',
      razorpayOrderId: rzpOrderId,
      refundedAmount: 0,
      timeline: [{ status: 'placed', date: new Date() }],
    };

    let txState: any = {
      _id: makeObjectId(),
      user: buyerId,
      order: orderId,
      provider: 'razorpay',
      providerOrderId: rzpOrderId,
      amount: 1499,
      refundedAmount: 0,
      currency: 'INR',
      status: 'created',
      signatureVerificationStatus: 'pending',
      processedWebhookEvents: [],
      refunds: [],
    };

    const createdEntitlements: any[] = [];
    let licenseAllocationCount = 0;
    let bundleSalesIncrements = 0;

    setRazorpayTestOverrides({
      keyId: TEST_KEY_ID,
      keySecret: TEST_KEY_SECRET,
      webhookSecret: TEST_WEBHOOK_SECRET,
      client: {
        orders: { create: async () => ({}) },
        payments: {
          fetch: async (pid: string) => ({
            id: pid,
            order_id: rzpOrderId,
            amount: 149900,
            currency: 'INR',
            status: 'captured',
            method: 'upi',
          }),
          refund: async () => ({}),
        },
      },
    });

    const bundleDoc = {
      _id: bundleId,
      title: 'Creator All-In-One Bundle',
      status: 'active',
      enabled: true,
      includedProducts: [
        { product: prodFileId },
        { product: prodLicenseId },
        { product: prodLinkId },
      ],
      purchaseOptions: [{ durationType: 'lifetime', price: 1499, originalPrice: 2499, enabled: true }],
    };

    const productsById: Record<string, any> = {
      [prodFileId.toString()]: {
        _id: prodFileId,
        title: 'Template Pack',
        status: 'active',
        purchaseOptions: [
          { durationType: 'lifetime', price: 699, enabled: true, deliveryType: 'file', accessRules: { maxDownloads: 3 } },
        ],
      },
      [prodLicenseId.toString()]: {
        _id: prodLicenseId,
        title: 'Desktop License Tool',
        status: 'active',
        purchaseOptions: [
          { durationType: 'lifetime', price: 999, enabled: true, deliveryType: 'license', accessRules: {} },
        ],
      },
      [prodLinkId.toString()]: {
        _id: prodLinkId,
        title: 'Hosted Notion Portal',
        status: 'active',
        purchaseOptions: [
          { durationType: 'lifetime', price: 801, enabled: true, deliveryType: 'hosted_link', accessRules: { allowHostedLink: true } },
        ],
      },
    };

    const restores = [
      stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
        uid: 'buyer-rzp-2',
        email: 'buyer2@streamkart.in',
        email_verified: true,
      })),
      stubMethod(User, 'findOne', async () => {
        const userDoc: any = {
          _id: buyerId,
          firebaseUid: 'buyer-rzp-2',
          email: 'buyer2@streamkart.in',
          name: 'Buyer Two',
          role: 'buyer',
          isBanned: false,
          save: async () => userDoc,
        };
        return userDoc;
      }),
      stubMethod(Notification, 'create', async () => ({})),
      stubMethod(Order, 'findById', async () => orderState),
      stubMethod(Order, 'findOne', async () => orderState),
      stubMethod(Order, 'findOneAndUpdate', async (filter: any, update: any) => {
        const allowed = Array.isArray(filter.paymentStatus?.$in)
          ? filter.paymentStatus.$in
          : [filter.paymentStatus];
        if (!allowed.includes(orderState.paymentStatus)) return null;
        orderState = { ...orderState, ...update.$set };
        return orderState;
      }),
      stubMethod(PaymentTransaction, 'findOneAndUpdate', async (_filter: any, update: any) => {
        txState = { ...txState, ...update.$set };
        return txState;
      }),
      stubMethod(Bundle, 'findById', (id: any) => {
        const doc = id?.toString() === bundleId.toString() ? bundleDoc : null;
        return {
          select: () => ({ lean: async () => doc }),
          lean: async () => doc,
        };
      }),
      stubMethod(Bundle, 'findByIdAndUpdate', async () => {
        bundleSalesIncrements += 1;
        return bundleDoc;
      }),
      stubMethod(Product, 'findById', (id: any) => {
        const doc = productsById[id?.toString()] || null;
        return {
          lean: async () => doc,
        };
      }),
      stubMethod(DigitalAsset, 'find', (filter: any) => ({
        select: () => ({
          lean: async () =>
            filter.product?.toString() === prodFileId.toString() ? [{ _id: assetFileId }] : [],
        }),
      })),
      stubMethod(LicenseKey, 'findOneAndUpdate', async () => {
        licenseAllocationCount += 1;
        return { _id: licenseKeyId, status: 'assigned' };
      }),
      stubMethod(OrderEntitlement, 'findOne', async (filter: any) =>
        createdEntitlements.find(
          (e) => e.order.toString() === filter.order.toString() && e.product.toString() === filter.product.toString()
        ) || null
      ),
      stubMethod(OrderEntitlement, 'create', async (doc: any) => {
        createdEntitlements.push(doc);
        return doc;
      }),
    ];

    try {
      // 1. Invalid signature must be rejected without touching order or activating entitlements
      const badVerify = await requestJson('/api/payments/razorpay/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-buyer-token' },
        body: {
          orderId: orderId.toString(),
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: 'deadbeef'.repeat(8),
        },
      });
      assert.equal(badVerify.status, 400);
      assert.equal(orderState.paymentStatus, 'pending');
      assert.equal(txState.signatureVerificationStatus, 'failed');
      assert.equal(createdEntitlements.length, 0);

      // 2. Valid HMAC-SHA256 signature succeeds and activates all 3 bundle delivery types
      const validSig = signCheckout(rzpOrderId, rzpPaymentId);
      const okVerify = await requestJson('/api/payments/razorpay/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-buyer-token' },
        body: {
          orderId: orderId.toString(),
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: validSig,
        },
      });

      assert.equal(okVerify.status, 200);
      assert.equal(okVerify.body.data.verified, true);
      assert.equal(okVerify.body.data.alreadyProcessed, false);
      assert.equal(orderState.paymentStatus, 'payment_verified');
      assert.equal(txState.status, 'captured');
      assert.equal(createdEntitlements.length, 3);
      assert.equal(licenseAllocationCount, 1);
      assert.equal(bundleSalesIncrements, 1);
      assert.equal(createdEntitlements[0].expiresAt, null); // lifetime
      assert.equal(createdEntitlements[0].maxDownloads, 3);
      assert.equal(createdEntitlements[1].licenseKey.toString(), licenseKeyId.toString());
      assert.equal(createdEntitlements[2].deliveryType, 'hosted_link');

      // 3. Duplicate /verify replay is idempotent and does NOT double-allocate licenses or sales
      const duplicateVerify = await requestJson('/api/payments/razorpay/verify', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-buyer-token' },
        body: {
          orderId: orderId.toString(),
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: validSig,
        },
      });
      assert.equal(duplicateVerify.status, 200);
      assert.equal(duplicateVerify.body.data.alreadyProcessed, true);
      assert.equal(createdEntitlements.length, 3);
      assert.equal(licenseAllocationCount, 1);
      assert.equal(bundleSalesIncrements, 1);
    } finally {
      restores.forEach((fn) => fn());
    }
  });

  test('Webhooks enforce raw-body HMAC verification, reject failed payment activations, and deduplicate replays & out-of-order failure events', async () => {
    const buyerId = makeObjectId();
    const productId = makeObjectId();
    const failedOrderId = makeObjectId();
    const paidOrderId = makeObjectId();

    const orders: Record<string, any> = {
      order_rzp_fail_1: {
        _id: failedOrderId,
        user: buyerId,
        product: productId,
        orderType: 'product',
        selectedDuration: '1_week',
        amount: 299,
        currency: 'INR',
        paymentMethod: 'razorpay',
        paymentStatus: 'pending',
        orderStatus: 'placed',
        razorpayOrderId: 'order_rzp_fail_1',
      },
      order_rzp_paid_1: {
        _id: paidOrderId,
        user: buyerId,
        product: productId,
        orderType: 'product',
        selectedDuration: '1_month',
        amount: 599,
        currency: 'INR',
        paymentMethod: 'razorpay',
        paymentStatus: 'payment_verified',
        orderStatus: 'placed',
        razorpayOrderId: 'order_rzp_paid_1',
      },
    };

    const txs: Record<string, any> = {
      order_rzp_fail_1: {
        _id: makeObjectId(),
        user: buyerId,
        order: failedOrderId,
        provider: 'razorpay',
        providerOrderId: 'order_rzp_fail_1',
        amount: 299,
        status: 'created',
        processedWebhookEvents: [],
      },
      order_rzp_paid_1: {
        _id: makeObjectId(),
        user: buyerId,
        order: paidOrderId,
        provider: 'razorpay',
        providerOrderId: 'order_rzp_paid_1',
        amount: 599,
        status: 'captured',
        webhookEventId: 'evt_capture_initial',
        processedWebhookEvents: ['evt_capture_initial'],
      },
    };

    let entitlementsActivated = false;

    setRazorpayTestOverrides({
      keyId: TEST_KEY_ID,
      keySecret: TEST_KEY_SECRET,
      webhookSecret: TEST_WEBHOOK_SECRET,
    });

    const restores = [
      stubMethod(PaymentTransaction, 'findOne', (filter: any) => {
        let matched: any = null;
        if (filter.$or) {
          const eventId = filter.$or[0]?.webhookEventId;
          matched = Object.values(txs).find(
            (t) => t.webhookEventId === eventId || (t.processedWebhookEvents || []).includes(eventId)
          );
        } else if (filter.providerOrderId) {
          matched = txs[filter.providerOrderId] || null;
        }
        return {
          select: () => ({ lean: async () => matched }),
          lean: async () => matched,
        };
      }),
      stubMethod(PaymentTransaction, 'findOneAndUpdate', async (filter: any, update: any) => {
        const tx = txs[filter.providerOrderId];
        if (!tx) return null;
        if (filter.status?.$in && !filter.status.$in.includes(tx.status)) {
          return null;
        }
        if (filter.status?.$nin && filter.status.$nin.includes(tx.status)) {
          return null;
        }
        if (typeof filter.status === 'string' && filter.status !== tx.status) {
          return null;
        }
        Object.assign(tx, update.$set);
        if (update.$addToSet?.processedWebhookEvents) {
          tx.processedWebhookEvents.push(update.$addToSet.processedWebhookEvents);
        }
        return tx;
      }),
      stubMethod(Notification, 'create', async () => ({})),
      stubMethod(Order, 'findOneAndUpdate', async (filter: any, update: any) => {
        const order = Object.values(orders).find((o) => o._id.toString() === filter._id.toString());
        if (!order) return null;
        const allowed = filter.paymentStatus?.$in || [filter.paymentStatus];
        if (!allowed.includes(order.paymentStatus)) return null;
        Object.assign(order, update.$set);
        return order;
      }),
      stubMethod(OrderEntitlement, 'create', async () => {
        entitlementsActivated = true;
        return {};
      }),
    ];

    try {
      // 1. Invalid webhook signature must return 401
      const failPayload = JSON.stringify({
        event: 'payment.failed',
        payload: { payment: { entity: { id: 'pay_fail_1', order_id: 'order_rzp_fail_1', error_description: 'Card declined' } } },
      });
      const badWebhook = await requestRawWebhook(failPayload, {
        'x-razorpay-signature': '00112233'.repeat(8),
        'x-razorpay-event-id': 'evt_fail_1',
      });
      assert.equal(badWebhook.status, 401);

      // 2. Valid payment.failed webhook marks pending order failed and never activates entitlements
      const goodFailWebhook = await requestRawWebhook(failPayload, {
        'x-razorpay-signature': signWebhookRaw(failPayload),
        'x-razorpay-event-id': 'evt_fail_1',
      });
      assert.equal(goodFailWebhook.status, 200);
      assert.equal(orders.order_rzp_fail_1.paymentStatus, 'failed');
      assert.equal(txs.order_rzp_fail_1.status, 'failed');
      assert.equal(entitlementsActivated, false);

      // 3. Duplicate replay of evt_fail_1 is ignored idempotently
      const dupWebhook = await requestRawWebhook(failPayload, {
        'x-razorpay-signature': signWebhookRaw(failPayload),
        'x-razorpay-event-id': 'evt_fail_1',
      });
      assert.equal(dupWebhook.status, 200);
      assert.equal(dupWebhook.body.data.duplicate, true);

      // 4. Out-of-order payment.failed for already captured/verified order does NOT downgrade it
      const staleFailPayload = JSON.stringify({
        event: 'payment.failed',
        payload: { payment: { entity: { id: 'pay_stale_1', order_id: 'order_rzp_paid_1' } } },
      });
      const staleRes = await requestRawWebhook(staleFailPayload, {
        'x-razorpay-signature': signWebhookRaw(staleFailPayload),
        'x-razorpay-event-id': 'evt_stale_fail',
      });
      assert.equal(staleRes.status, 200);
      assert.equal(orders.order_rzp_paid_1.paymentStatus, 'payment_verified');
      assert.equal(txs.order_rzp_paid_1.status, 'captured');

      // 5. Webhook payment.captured activates an unpaid product order idempotently
      orders.order_rzp_fail_1.paymentStatus = 'pending';
      txs.order_rzp_fail_1.status = 'created';
      const restoreProductFindById = stubMethod(Product, 'findById', () => ({
        lean: async () => ({
          _id: productId,
          title: 'Single D2C Tool',
          status: 'active',
          purchaseOptions: [
            { durationType: '1_week', price: 299, enabled: true, deliveryType: 'hosted_link', accessRules: {} },
          ],
        }),
      }));
      const restoreProductUpdate = stubMethod(Product, 'findByIdAndUpdate', async () => ({}));
      const restoreDigitalAssetFind = stubMethod(DigitalAsset, 'find', () => ({
        select: () => ({ lean: async () => [] }),
      }));
      const restoreEntFindOne = stubMethod(OrderEntitlement, 'findOne', async () => null);
      const restoreOrderFindOne = stubMethod(Order, 'findOne', async () => orders.order_rzp_fail_1);

      try {
        const capturePayload = JSON.stringify({
          event: 'payment.captured',
          payload: {
            payment: {
              entity: {
                id: 'pay_capture_webhook_1',
                order_id: 'order_rzp_fail_1',
                amount: 29900,
                currency: 'INR',
                status: 'captured',
                method: 'card',
              },
            },
          },
        });
        const captureSig = signWebhookRaw(capturePayload);
        const capRes1 = await requestRawWebhook(capturePayload, {
          'x-razorpay-signature': captureSig,
          'x-razorpay-event-id': 'evt_capture_2',
        });
        assert.equal(capRes1.status, 200);
        assert.equal(orders.order_rzp_fail_1.paymentStatus, 'payment_verified');
        assert.equal(txs.order_rzp_fail_1.status, 'captured');
        assert.equal(entitlementsActivated, true);

        const capRes2 = await requestRawWebhook(capturePayload, {
          'x-razorpay-signature': captureSig,
          'x-razorpay-event-id': 'evt_capture_2',
        });
        assert.equal(capRes2.status, 200);
        assert.equal(capRes2.body.data.duplicate, true);
      } finally {
        restoreProductFindById();
        restoreProductUpdate();
        restoreDigitalAssetFind();
        restoreEntFindOne();
        restoreOrderFindOne();
      }
    } finally {
      restores.forEach((fn) => fn());
    }
  });

  test('Admin refunds support partial & full refunds, block duplicate idempotencyKeys, and revoke entitlements on full refund', async () => {
    const adminId = makeObjectId();
    const buyerId = makeObjectId();
    const orderId = makeObjectId();
    const txId = makeObjectId();

    const orderDoc: any = {
      _id: orderId,
      user: buyerId,
      amount: 1000,
      currency: 'INR',
      paymentMethod: 'razorpay',
      paymentStatus: 'payment_verified',
      orderStatus: 'placed',
      razorpayOrderId: 'order_rzp_refund_1',
      razorpayPaymentId: 'pay_rzp_refund_1',
      refundStatus: 'none',
      refundedAmount: 0,
    };

    const txDoc: any = {
      _id: txId,
      user: buyerId,
      order: orderId,
      provider: 'razorpay',
      providerOrderId: 'order_rzp_refund_1',
      providerPaymentId: 'pay_rzp_refund_1',
      amount: 1000,
      refundedAmount: 0,
      currency: 'INR',
      status: 'captured',
      refunds: [],
      metadata: {},
    };

    const entitlementDoc: any = {
      order: orderId,
      status: 'active',
    };
    const licenseDoc: any = {
      assignedOrder: orderId,
      status: 'assigned',
    };
    const razorpayRefundCalls: number[] = [];

    setRazorpayTestOverrides({
      keyId: TEST_KEY_ID,
      keySecret: TEST_KEY_SECRET,
      webhookSecret: TEST_WEBHOOK_SECRET,
      client: {
        orders: { create: async () => ({}) },
        payments: {
          fetch: async () => ({}),
          refund: async (_paymentId: string, params: any) => {
            razorpayRefundCalls.push(params.amount);
            return {
              id: `rfnd_${razorpayRefundCalls.length}`,
              amount: params.amount,
              status: 'processed',
            };
          },
        },
      },
    });

    const restores = [
      stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
        uid: 'admin-rzp-uid',
        email: 'admin@streamkart.in',
        email_verified: true,
      })),
      stubMethod(User, 'findOne', async () => {
        const userDoc: any = {
          _id: adminId,
          firebaseUid: 'admin-rzp-uid',
          email: 'admin@streamkart.in',
          role: 'admin',
          isBanned: false,
          save: async () => userDoc,
        };
        return userDoc;
      }),
      stubMethod(Order, 'findById', async () => orderDoc),
      stubMethod(Order, 'findByIdAndUpdate', async (_id: any, update: any) => {
        Object.assign(orderDoc, update.$set);
        return orderDoc;
      }),
      stubMethod(PaymentTransaction, 'findOneAndUpdate', async (filter: any, update: any) => {
        const allowed = filter.status?.$in || [];
        if (!allowed.includes(txDoc.status) || txDoc.metadata?.refundInProgress) return null;
        if (update.$set) {
          if (update.$set['metadata.refundInProgress']) {
            txDoc.metadata.refundInProgress = true;
          }
        }
        return txDoc;
      }),
      stubMethod(PaymentTransaction, 'findByIdAndUpdate', async (_id: any, update: any) => {
        if (update.$set) Object.assign(txDoc, update.$set);
        if (update.$push?.refunds) txDoc.refunds.push(update.$push.refunds);
        if (update.$unset && 'metadata.refundInProgress' in update.$unset) {
          delete txDoc.metadata.refundInProgress;
        }
        return txDoc;
      }),
      stubMethod(OrderEntitlement, 'updateMany', async () => {
        entitlementDoc.status = 'refunded';
        return { modifiedCount: 1 };
      }),
      stubMethod(LicenseKey, 'updateMany', async () => {
        licenseDoc.status = 'revoked';
        return { modifiedCount: 1 };
      }),
    ];

    try {
      // 1. Partial refund ₹400 leaves entitlement active
      const partialRes = await requestJson('/api/payments/razorpay/refund', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
        body: {
          orderId: orderId.toString(),
          amount: 400,
          reason: 'Partial credit adjustment',
          idempotencyKey: 'ref-key-partial-1',
        },
      });
      assert.equal(partialRes.status, 200);
      assert.equal(partialRes.body.data.refund.isFullRefund, false);
      assert.equal(orderDoc.refundStatus, 'partial');
      assert.equal(orderDoc.refundedAmount, 400);
      assert.equal(orderDoc.paymentStatus, 'payment_verified');
      assert.equal(entitlementDoc.status, 'active');

      // 2. Duplicate idempotencyKey rejected cleanly without calling Razorpay again
      const dupRes = await requestJson('/api/payments/razorpay/refund', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
        body: {
          orderId: orderId.toString(),
          amount: 400,
          idempotencyKey: 'ref-key-partial-1',
        },
      });
      assert.equal(dupRes.status, 409);
      assert.equal(razorpayRefundCalls.length, 1);

      // 3. Attempting to refund more than remaining ₹600 is rejected
      const overRes = await requestJson('/api/payments/razorpay/refund', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
        body: {
          orderId: orderId.toString(),
          amount: 700,
          idempotencyKey: 'ref-key-over',
        },
      });
      assert.equal(overRes.status, 400);

      // 4. Remaining ₹600 full refund completes refund & revokes entitlement + license key
      const fullRes = await requestJson('/api/payments/razorpay/refund', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
        body: {
          orderId: orderId.toString(),
          reason: 'Customer requested full refund',
          idempotencyKey: 'ref-key-full-2',
        },
      });
      assert.equal(fullRes.status, 200);
      assert.equal(fullRes.body.data.refund.amount, 600);
      assert.equal(fullRes.body.data.refund.isFullRefund, true);
      assert.equal(orderDoc.paymentStatus, 'refunded');
      assert.equal(orderDoc.refundStatus, 'refunded');
      assert.equal(txDoc.status, 'refunded');
      assert.equal(entitlementDoc.status, 'refunded');
      assert.equal(licenseDoc.status, 'revoked');
      assert.deepEqual(razorpayRefundCalls, [40000, 60000]);
    } finally {
      restores.forEach((fn) => fn());
    }
  });
});
