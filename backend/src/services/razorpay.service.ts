import crypto from 'crypto';
import mongoose from 'mongoose';
import Razorpay from 'razorpay';
import { env } from '../config/env';

export class PaymentGatewayError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface RazorpayOrderCreateParams {
  amount: number;
  currency: 'INR';
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayRefundCreateParams {
  amount?: number;
  speed?: 'normal' | 'optimum';
  notes?: Record<string, string>;
  receipt?: string;
}

export interface RazorpayClientLike {
  orders: {
    create(params: RazorpayOrderCreateParams): Promise<any>;
  };
  payments: {
    fetch(paymentId: string): Promise<any>;
    capture?(paymentId: string, amount: number, currency: string): Promise<any>;
    refund(paymentId: string, params?: RazorpayRefundCreateParams): Promise<any>;
  };
  refunds?: {
    fetch(refundId: string): Promise<any>;
  };
}

let cachedClient: RazorpayClientLike | null = null;
let cachedCredentialDigest = '';

let testOverrides: {
  client?: RazorpayClientLike | null;
  keyId?: string | null;
  keySecret?: string | null;
  webhookSecret?: string | null;
} = {};

export const setRazorpayTestOverrides = (overrides?: {
  client?: RazorpayClientLike | null;
  keyId?: string | null;
  keySecret?: string | null;
  webhookSecret?: string | null;
}) => {
  testOverrides = overrides || {};
};

export const getRazorpayConfig = () => {
  const keyId =
    testOverrides.keyId !== undefined && testOverrides.keyId !== null
      ? testOverrides.keyId
      : process.env.RAZORPAY_KEY_ID || env.RAZORPAY_KEY_ID || '';
  const keySecret =
    testOverrides.keySecret !== undefined && testOverrides.keySecret !== null
      ? testOverrides.keySecret
      : process.env.RAZORPAY_KEY_SECRET || env.RAZORPAY_KEY_SECRET || '';
  const webhookSecret =
    testOverrides.webhookSecret !== undefined && testOverrides.webhookSecret !== null
      ? testOverrides.webhookSecret
      : process.env.RAZORPAY_WEBHOOK_SECRET || env.RAZORPAY_WEBHOOK_SECRET || '';

  return { keyId, keySecret, webhookSecret };
};

export const getRazorpayClient = (): RazorpayClientLike => {
  if (testOverrides.client) {
    return testOverrides.client;
  }

  const { keyId, keySecret } = getRazorpayConfig();
  if (!keyId || !keySecret) {
    throw new PaymentGatewayError(
      'Razorpay payment gateway is not configured on the server.',
      503,
      'RAZORPAY_NOT_CONFIGURED'
    );
  }

  const digest = crypto.createHash('sha256').update(`${keyId}:${keySecret}`).digest('hex');
  if (!cachedClient || cachedCredentialDigest !== digest) {
    cachedClient = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    }) as unknown as RazorpayClientLike;
    cachedCredentialDigest = digest;
  }

  return cachedClient;
};

export const toPaise = (amountInr: number): number => {
  const numeric = Number(amountInr);
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new PaymentGatewayError('Invalid INR monetary amount.', 400, 'INVALID_AMOUNT');
  }
  return Math.round(numeric * 100);
};

export const fromPaise = (amountPaise: number): number => {
  const numeric = Number(amountPaise);
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new PaymentGatewayError('Invalid paise monetary amount.', 400, 'INVALID_AMOUNT');
  }
  return Number((numeric / 100).toFixed(2));
};

const safeHexEqual = (expectedHex: string, providedHex: string): boolean => {
  const normalizedExpected = expectedHex.trim().toLowerCase();
  const normalizedProvided = String(providedHex || '').trim().toLowerCase();
  if (!normalizedExpected || !normalizedProvided) return false;
  if (!/^[a-f0-9]+$/.test(normalizedProvided)) return false;

  const expectedBuf = Buffer.from(normalizedExpected, 'hex');
  const providedBuf = Buffer.from(normalizedProvided, 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
};

export const verifyRazorpayPaymentSignature = (params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean => {
  const { keySecret } = getRazorpayConfig();
  if (!keySecret) {
    throw new PaymentGatewayError(
      'Razorpay secret is not configured for signature verification.',
      503,
      'RAZORPAY_NOT_CONFIGURED'
    );
  }

  const orderId = String(params.razorpayOrderId || '').trim();
  const paymentId = String(params.razorpayPaymentId || '').trim();
  const signature = String(params.razorpaySignature || '').trim();
  if (!orderId || !paymentId || !signature) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  return safeHexEqual(expectedSignature, signature);
};

export const verifyRazorpayWebhookSignature = (
  rawBody: Buffer | string,
  webhookSignature: string
): boolean => {
  const { webhookSecret } = getRazorpayConfig();
  if (!webhookSecret) {
    throw new PaymentGatewayError(
      'Razorpay webhook secret is not configured on the server.',
      503,
      'WEBHOOK_SECRET_MISSING'
    );
  }

  if (!rawBody || (Buffer.isBuffer(rawBody) ? rawBody.length === 0 : !String(rawBody).length)) {
    return false;
  }

  const sig = String(webhookSignature || '').trim();
  if (!sig) {
    return false;
  }

  const payloadBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(payloadBuffer)
    .digest('hex');

  return safeHexEqual(expectedSignature, sig);
};

/**
 * Runs work inside a MongoDB ACID transaction when connected to a replica set or sharded cluster,
 * and falls back cleanly to atomic single-document operations in standalone or mocked test mode.
 */
export const runWithOptionalTransaction = async <T>(
  work: (session?: mongoose.ClientSession) => Promise<T>
): Promise<T> => {
  if (mongoose.connection.readyState !== 1) {
    return work(undefined);
  }

  const topologyType = (mongoose.connection as any)?.client?.topology?.description?.type;
  const supportsTransactions =
    topologyType === 'ReplicaSetWithPrimary' || topologyType === 'Sharded';

  if (!supportsTransactions) {
    return work(undefined);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err: any) {
    const message = String(err?.message || '');
    if (
      err?.code === 20 ||
      message.includes('Transaction numbers are only allowed on a replica set member')
    ) {
      return work(undefined);
    }
    throw err;
  } finally {
    await session.endSession().catch(() => {});
  }
};
