import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';

// Provide safe test defaults before importing app/env so tests never require live credentials or touch MongoDB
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
import { isAllowedOrigin } from '../config/cors';
import { initSocket, verifySocketOrderAccess, canViewUserPresence } from '../socket';
import { User } from '../models/User';
import { Product } from '../models/Product';
import { Order } from '../models/Order';
import { BundleOrder } from '../models/BundleOrder';
import { Coupon } from '../models/Coupon';
import { CouponRedemption } from '../models/CouponRedemption';
import { Transaction } from '../models/Transaction';
import { WalletTopup } from '../models/WalletTopup';
import { BuyerWithdrawal } from '../models/BuyerWithdrawal';
import PaymentVerification from '../models/PaymentVerification';
import { Withdrawal } from '../models/Withdrawal';
import { Message } from '../models/Message';
import {
  calculateServerDiscount,
  canCompleteOrDeliverOrder,
  creditSellerForVerifiedOrder,
  resolvePaymentMethodAndStatus,
  PricingError,
} from '../utils/pricing';

let server: http.Server;
let baseUrl: string;
let ioServer: ReturnType<typeof initSocket>;

const makeObjectId = () => new mongoose.Types.ObjectId();

const requestJson = async (
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: any;
  } = {}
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

// Simple in-memory mock helper with restoration
const stubMethod = <T extends object, K extends keyof T>(obj: T, key: K, impl: any): (() => void) => {
  const original = obj[key];
  (obj as any)[key] = impl;
  return () => {
    (obj as any)[key] = original;
  };
};

describe('Phase 1 Security Hardening Suite', () => {
  before(async () => {
    server = http.createServer(app);
    ioServer = initSocket(server);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => {
      ioServer.close(() => resolve());
    });
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  test('TLS certificate validation is NOT globally disabled', () => {
    assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED, '0');
  });

  test('Missing authentication returns HTTP 401', async () => {
    const res = await requestJson('/api/auth/me');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test('TEST_TOKEN is strictly rejected with HTTP 401', async () => {
    const res = await requestJson('/api/auth/me', {
      headers: { Authorization: 'Bearer TEST_TOKEN' },
    });
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test('Invalid Firebase token is rejected with HTTP 401', async () => {
    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => {
      throw new Error('Firebase ID token has invalid signature');
    });
    try {
      const res = await requestJson('/api/auth/me', {
        headers: { Authorization: 'Bearer invalid.jwt.token' },
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    } finally {
      restoreVerify();
    }
  });

  test('Account takeover prevention: register ignores req.body.email & does not overwrite firebaseUid', async () => {
    const victimUser = {
      _id: makeObjectId(),
      name: 'Victim Admin',
      email: 'admin@streamkart.in',
      firebaseUid: 'victim-uid-123',
      role: 'admin',
      isVerified: true,
    };

    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'attacker-uid-999',
      email: 'attacker@example.com',
      email_verified: true,
      name: 'Attacker',
    }));
    const restoreUserFindOne = stubMethod(User, 'findOne', async (query: any) => {
      if (query?.firebaseUid === 'attacker-uid-999') return null;
      if (query?.email === 'attacker@example.com') return null;
      if (query?.email === 'admin@streamkart.in') return victimUser;
      return null;
    });
    let createdPayload: any = null;
    const restoreUserCreate = stubMethod(User, 'create', async (doc: any) => {
      createdPayload = doc;
      return { _id: makeObjectId(), ...doc };
    });

    try {
      const res = await requestJson('/api/auth/register', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-attacker-token' },
        body: { name: 'Attacker', email: 'admin@streamkart.in' },
      });

      assert.equal(res.status, 201);
      assert.equal(createdPayload.email, 'attacker@example.com');
      assert.equal(createdPayload.firebaseUid, 'attacker-uid-999');
      assert.equal(createdPayload.role, 'user');
      assert.equal(victimUser.firebaseUid, 'victim-uid-123');
    } finally {
      restoreVerify();
      restoreUserFindOne();
      restoreUserCreate();
    }
  });

  test('Account collision prevention: rejects UID mismatch on existing email with HTTP 409', async () => {
    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'new-uid-456',
      email: 'existing@example.com',
      email_verified: false,
    }));
    const restoreUserFindOne = stubMethod(User, 'findOne', async (query: any) => {
      if (query?.firebaseUid === 'new-uid-456') return null;
      if (query?.email === 'existing@example.com') {
        return { _id: makeObjectId(), email: 'existing@example.com', firebaseUid: 'original-uid-111' };
      }
      return null;
    });

    try {
      const res = await requestJson('/api/auth/me', {
        headers: { Authorization: 'Bearer colliding-token' },
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.success, false);
    } finally {
      restoreVerify();
      restoreUserFindOne();
    }
  });

  test('Unauthenticated admin access is rejected (/debug-stats removed, /stats returns 401)', async () => {
    const debugRes = await requestJson('/api/admin/debug-stats');
    assert.equal(debugRes.status, 401);

    const statsRes = await requestJson('/api/admin/stats');
    assert.equal(statsRes.status, 401);

    const usersRes = await requestJson('/api/admin/users');
    assert.equal(usersRes.status, 401);

    // Even as an authenticated admin, /debug-stats no longer exists (404)
    const adminId = makeObjectId();
    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'admin-uid',
      email: 'admin@streamkart.in',
      email_verified: true,
    }));
    const restoreUserFindOne = stubMethod(User, 'findOne', async () => ({
      _id: adminId,
      firebaseUid: 'admin-uid',
      email: 'admin@streamkart.in',
      role: 'admin',
      isVerified: true,
    }));
    try {
      const adminDebugRes = await requestJson('/api/admin/debug-stats', {
        headers: { Authorization: 'Bearer valid-admin-token' },
      });
      assert.equal(adminDebugRes.status, 404);
    } finally {
      restoreVerify();
      restoreUserFindOne();
    }
  });

  test('Non-admin users cannot access admin operations (HTTP 403)', async () => {
    const regularUser = {
      _id: makeObjectId(),
      email: 'buyer@example.com',
      firebaseUid: 'buyer-uid',
      role: 'user',
      isVerified: true,
    };

    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'buyer-uid',
      email: 'buyer@example.com',
      email_verified: true,
    }));
    const restoreUserFindOne = stubMethod(User, 'findOne', async () => regularUser);

    try {
      const res1 = await requestJson('/api/admin/stats', {
        headers: { Authorization: 'Bearer valid-user-token' },
      });
      assert.equal(res1.status, 403);

      const res2 = await requestJson('/api/admin/wallet/topups', {
        headers: { Authorization: 'Bearer valid-user-token' },
      });
      assert.equal(res2.status, 403);

      const res3 = await requestJson('/api/payment-verifications', {
        headers: { Authorization: 'Bearer valid-user-token' },
      });
      assert.equal(res3.status, 403);
    } finally {
      restoreVerify();
      restoreUserFindOne();
    }
  });

  test('Unpaid orders cannot be completed or delivered and never credit seller wallet', async () => {
    const buyerId = makeObjectId();
    const sellerId = makeObjectId();
    const orderId = makeObjectId();

    const unpaidOrder = {
      _id: orderId,
      user: buyerId,
      seller: sellerId,
      amount: 500,
      paymentStatus: 'pending',
      orderStatus: 'placed',
      timeline: [],
      save: async () => unpaidOrder,
    };

    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'buyer-uid',
      email: 'buyer@example.com',
      email_verified: true,
    }));
    const restoreUserFindOne = stubMethod(User, 'findOne', async () => ({
      _id: buyerId,
      firebaseUid: 'buyer-uid',
      email: 'buyer@example.com',
      role: 'user',
      isVerified: true,
    }));
    const restoreOrderFindById = stubMethod(Order, 'findById', async () => unpaidOrder);

    try {
      const res = await requestJson(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        headers: { Authorization: 'Bearer valid-buyer-token' },
        body: { orderStatus: 'completed' },
      });
      assert.equal(res.status, 400);
      assert.match(res.body.message, /unpaid|verified/i);

      const gate = canCompleteOrDeliverOrder('pending', 'placed');
      assert.equal(gate.allowed, false);

      const credited = await creditSellerForVerifiedOrder({
        _id: orderId,
        seller: sellerId,
        amount: 500,
        paymentStatus: 'pending',
      });
      assert.equal(credited, false);
    } finally {
      restoreVerify();
      restoreUserFindOne();
      restoreOrderFindById();
    }
  });

  test('Client-controlled totals cannot manipulate checkout pricing or bypass coupon payment rules', async () => {
    // Unit pricing checks
    const fixedDiscount = calculateServerDiscount(500, {
      discountType: 'fixed',
      discountValue: 100,
    });
    assert.equal(fixedDiscount.finalAmount, 400);

    assert.throws(
      () => resolvePaymentMethodAndStatus('coupon', 400, true),
      (err: any) => err instanceof PricingError && err.statusCode === 400
    );

    // End-to-end controller check: createOrder ignores client cartTotal=0.01 and rejects paymentMethod='coupon'
    const buyerId = makeObjectId();
    const sellerId = makeObjectId();
    const productId = makeObjectId();
    const couponId = makeObjectId();

    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'buyer-uid',
      email: 'buyer@example.com',
      email_verified: true,
    }));
    const restoreUserFindOne = stubMethod(User, 'findOne', async () => ({
      _id: buyerId,
      firebaseUid: 'buyer-uid',
      email: 'buyer@example.com',
      role: 'user',
      isVerified: true,
      walletBalance: 1000,
    }));
    const restoreProductFindById = stubMethod(Product, 'findById', async () => ({
      _id: productId,
      title: 'Pro Digital Kit',
      price: 500,
      status: 'active',
      seller: sellerId,
    }));
    const restoreCouponFindOne = stubMethod(Coupon, 'findOne', async () => ({
      _id: couponId,
      code: 'SAVE50',
      discountType: 'fixed',
      discountValue: 50,
      isActive: true,
      usageCount: 0,
      maxUsage: 10,
    }));
    const restoreRedemptionFindOne = stubMethod(CouponRedemption, 'findOne', async () => null);

    try {
      const res = await requestJson('/api/orders', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-buyer-token' },
        body: {
          productId: productId.toString(),
          paymentMethod: 'coupon',
          couponCode: 'SAVE50',
          cartTotal: 0.01,
          discountAmount: 500,
          paymentStatus: 'not_required',
        },
      });
      assert.equal(res.status, 400);
      assert.match(res.body.message, /100%|coupon/i);
    } finally {
      restoreVerify();
      restoreUserFindOne();
      restoreProductFindById();
      restoreCouponFindOne();
      restoreRedemptionFindOne();
    }
  });

  test('Duplicate financial operations are rejected atomically', async () => {
    const adminId = makeObjectId();
    const topupId = makeObjectId();
    const orderId = makeObjectId();
    const sellerId = makeObjectId();

    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
      uid: 'admin-uid',
      email: 'admin@streamkart.in',
      email_verified: true,
    }));
    const restoreUserFindOne = stubMethod(User, 'findOne', async () => ({
      _id: adminId,
      firebaseUid: 'admin-uid',
      email: 'admin@streamkart.in',
      role: 'admin',
      isVerified: true,
    }));

    // Simulate atomic transition returning null because status is already 'completed'
    const restoreTopupUpdate = stubMethod(WalletTopup, 'findOneAndUpdate', async () => null);
    const restoreTopupFindById = stubMethod(WalletTopup, 'findById', () => ({
      lean: async () => ({ _id: topupId, status: 'completed', amount: 200 }),
    }));
    let walletIncrementCalled = false;
    const restoreUserUpdate = stubMethod(User, 'findByIdAndUpdate', async () => {
      walletIncrementCalled = true;
      return null;
    });

    // Simulate duplicate seller credit Transaction (Mongo E11000 unique index violation)
    const restoreTxCreate = stubMethod(Transaction, 'create', async () => {
      const err: any = new Error('Duplicate key');
      err.code = 11000;
      throw err;
    });

    try {
      const res = await requestJson(`/api/admin/wallet/topups/${topupId}/approve`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-admin-token' },
      });
      assert.equal(res.status, 400);
      assert.match(res.body.message, /already completed/i);
      assert.equal(walletIncrementCalled, false);

      // Also verify duplicate refund rejection returns 400
      const restoreRefundUpdate = stubMethod(BuyerWithdrawal, 'findOneAndUpdate', async () => null);
      const restoreRefundFindById = stubMethod(BuyerWithdrawal, 'findById', () => ({
        lean: async () => ({ _id: topupId, status: 'rejected' }),
      }));
      try {
        const refundRes = await requestJson(`/api/admin/wallet/refunds/${topupId}/reject`, {
          method: 'POST',
          headers: { Authorization: 'Bearer valid-admin-token' },
          body: { rejectionReason: 'Duplicate attempt' },
        });
        assert.equal(refundRes.status, 400);
        assert.equal(walletIncrementCalled, false);
      } finally {
        restoreRefundUpdate();
        restoreRefundFindById();
      }

      // Also verify duplicate payment verification approval returns 400
      const restorePVUpdate = stubMethod(PaymentVerification, 'findOneAndUpdate', async () => null);
      const restorePVFindById = stubMethod(PaymentVerification, 'findById', () => ({
        lean: async () => ({ _id: topupId, status: 'payment_verified' }),
      }));
      try {
        const pvRes = await requestJson(`/api/payment-verifications/${topupId}/approve`, {
          method: 'POST',
          headers: { Authorization: 'Bearer valid-admin-token' },
        });
        assert.equal(pvRes.status, 400);
      } finally {
        restorePVUpdate();
        restorePVFindById();
      }

      // Also verify duplicate payout rejection returns 400
      const restorePayoutUpdate = stubMethod(Withdrawal, 'findOneAndUpdate', () => ({
        populate: async () => null,
      }));
      const restorePayoutFindById = stubMethod(Withdrawal, 'findById', () => ({
        lean: async () => ({ _id: topupId, status: 'rejected' }),
      }));
      try {
        const payoutRes = await requestJson(`/api/payouts/admin/requests/${topupId}/reject`, {
          method: 'POST',
          headers: { Authorization: 'Bearer valid-admin-token' },
          body: { rejectionReason: 'Duplicate' },
        });
        assert.equal(payoutRes.status, 400);
      } finally {
        restorePayoutUpdate();
        restorePayoutFindById();
      }

      // Verify duplicate Transaction credit does not increment seller wallet
      const credited = await creditSellerForVerifiedOrder({
        _id: orderId,
        seller: sellerId,
        amount: 500,
        paymentStatus: 'payment_verified',
      });
      assert.equal(credited, false);
      assert.equal(walletIncrementCalled, false);
    } finally {
      restoreVerify();
      restoreUserFindOne();
      restoreTopupUpdate();
      restoreTopupFindById();
      restoreUserUpdate();
      restoreTxCreate();
    }
  });

  test('Unauthorized Socket.IO CORS, handshake auth, room access, and presence queries are denied', async () => {
    // 1. CORS origin enforcement
    assert.equal(isAllowedOrigin('https://streamkart.in'), true);
    assert.equal(isAllowedOrigin('https://streamkart-preview.vercel.app'), true);
    assert.equal(isAllowedOrigin('https://evil-phishing.vercel.app'), false);
    assert.equal(isAllowedOrigin('https://attacker.com'), false);

    // 2. Socket.IO middleware rejects missing / TEST_TOKEN / invalid tokens
    const runSocketMiddleware = (token?: string) =>
      new Promise<Error | null>((resolve) => {
        const fakeSocket: any = { handshake: { auth: token !== undefined ? { token } : {} }, data: {} };
        const nsp = ioServer.of('/') as any;
        const middlewares = (nsp._fns || []) as Array<(s: any, next: (err?: any) => void) => void>;
        assert.ok(middlewares.length > 0);
        middlewares[0](fakeSocket, (err?: Error) => resolve(err || null));
      });

    const missingErr = await runSocketMiddleware(undefined);
    assert.ok(missingErr instanceof Error);

    const testTokenErr = await runSocketMiddleware('TEST_TOKEN');
    assert.ok(testTokenErr instanceof Error);

    const restoreVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => {
      throw new Error('bad token');
    });
    try {
      const invalidErr = await runSocketMiddleware('invalid-token');
      assert.ok(invalidErr instanceof Error);
    } finally {
      restoreVerify();
    }

    // 3. Order room & presence access control
    const buyerId = makeObjectId();
    const sellerId = makeObjectId();
    const outsiderId = makeObjectId();
    const orderId = makeObjectId();

    const restoreOrderFindById = stubMethod(Order, 'findById', () => ({
      select: () => ({
        lean: async () => ({ _id: orderId, user: buyerId, seller: sellerId }),
      }),
    }));
    const restoreBundleFindById = stubMethod(BundleOrder, 'findById', () => ({
      select: () => ({ lean: async () => null }),
    }));
    const restoreOrderExists = stubMethod(Order, 'exists', async (q: any) => {
      const matchesBuyerSeller = q?.$or?.some(
        (pair: any) =>
          (pair.user === buyerId.toString() && pair.seller === sellerId.toString()) ||
          (pair.user === sellerId.toString() && pair.seller === buyerId.toString())
      );
      return matchesBuyerSeller ? { _id: orderId } : null;
    });
    const restoreBundleExists = stubMethod(BundleOrder, 'exists', async () => null);

    try {
      const outsiderAccess = await verifySocketOrderAccess(
        outsiderId.toString(),
        'user',
        orderId.toString()
      );
      assert.equal(outsiderAccess.allowed, false);

      const buyerAccess = await verifySocketOrderAccess(buyerId.toString(), 'user', orderId.toString());
      assert.equal(buyerAccess.allowed, true);

      const adminAccess = await verifySocketOrderAccess(
        outsiderId.toString(),
        'admin',
        orderId.toString()
      );
      assert.equal(adminAccess.allowed, true);

      const outsiderPresence = await canViewUserPresence(
        outsiderId.toString(),
        'user',
        buyerId.toString()
      );
      assert.equal(outsiderPresence, false);

      const counterpartyPresence = await canViewUserPresence(
        buyerId.toString(),
        'user',
        sellerId.toString()
      );
      assert.equal(counterpartyPresence, true);

      // Verify PUT /api/orders/:id/seen HTTP endpoint also denies outsider with 403
      const restoreAuthVerify = stubMethod(firebaseAuth, 'verifyIdToken', async () => ({
        uid: 'outsider-uid',
        email: 'outsider@example.com',
        email_verified: true,
      }));
      const restoreAuthUser = stubMethod(User, 'findOne', async () => ({
        _id: outsiderId,
        firebaseUid: 'outsider-uid',
        email: 'outsider@example.com',
        role: 'user',
        isVerified: true,
      }));
      const restoreFullOrder = stubMethod(Order, 'findById', async () => ({
        _id: orderId,
        user: buyerId,
        seller: sellerId,
      }));
      let msgUpdated = false;
      const restoreMsgUpdate = stubMethod(Message, 'updateMany', async () => {
        msgUpdated = true;
        return { modifiedCount: 0 };
      });

      try {
        const seenRes = await requestJson(`/api/orders/${orderId}/seen`, {
          method: 'PUT',
          headers: { Authorization: 'Bearer valid-outsider-token' },
        });
        assert.equal(seenRes.status, 403);
        assert.equal(msgUpdated, false);
      } finally {
        restoreAuthVerify();
        restoreAuthUser();
        restoreFullOrder();
        restoreMsgUpdate();
      }
    } finally {
      restoreOrderFindById();
      restoreBundleFindById();
      restoreOrderExists();
      restoreBundleExists();
    }
  });
});
