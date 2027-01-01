import dotenv from 'dotenv';
dotenv.config();

interface EnvConfig {
  PORT: number;
  NODE_ENV: string;
  MONGODB_URI: string;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL: string;
  FIREBASE_PRIVATE_KEY: string;
  JWT_EXPIRES_IN: string;
  CLIENT_URL: string;
  ADMIN_EMAIL: string;
  SMTP_USER: string;
  SMTP_PASS: string;
  R2_ACCOUNT_ID: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  R2_BUCKET_NAME: string;
  R2_ENDPOINT: string;
  R2_PUBLIC_URL: string;
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
  RAZORPAY_WEBHOOK_SECRET: string;
}

const getEnv = (key: string, fallback?: string): string => {
  const value = process.env[key];
  if (value !== undefined && value !== '') {
    return value;
  }
  if (fallback !== undefined) {
    return fallback;
  }
  throw new Error(`CRITICAL: Missing required environment variable: ${key}`);
};

const r2AccountId = getEnv('R2_ACCOUNT_ID', '');
const defaultR2Endpoint = r2AccountId ? `https://${r2AccountId}.r2.cloudflarestorage.com` : '';

export const env: EnvConfig = {
  PORT: parseInt(getEnv('PORT', '5000'), 10),
  NODE_ENV: getEnv('NODE_ENV', 'development'),
  MONGODB_URI: getEnv('MONGODB_URI'),
  FIREBASE_PROJECT_ID: getEnv('FIREBASE_PROJECT_ID'),
  FIREBASE_CLIENT_EMAIL: getEnv('FIREBASE_CLIENT_EMAIL'),
  FIREBASE_PRIVATE_KEY: getEnv('FIREBASE_PRIVATE_KEY').replace(/\\n/g, '\n'),
  JWT_EXPIRES_IN: getEnv('JWT_EXPIRES_IN', '30d'),
  CLIENT_URL: getEnv('CLIENT_URL', 'http://localhost:5173'),
  ADMIN_EMAIL: getEnv('ADMIN_EMAIL', ''),
  SMTP_USER: getEnv('SMTP_USER', ''),
  SMTP_PASS: getEnv('SMTP_PASS', ''),
  R2_ACCOUNT_ID: r2AccountId,
  R2_ACCESS_KEY_ID: getEnv('R2_ACCESS_KEY_ID', ''),
  R2_SECRET_ACCESS_KEY: getEnv('R2_SECRET_ACCESS_KEY', ''),
  R2_BUCKET_NAME: getEnv('R2_BUCKET_NAME', 'streamkart-assets'),
  R2_ENDPOINT: getEnv('R2_ENDPOINT', defaultR2Endpoint),
  R2_PUBLIC_URL: getEnv('R2_PUBLIC_URL', ''),
  RAZORPAY_KEY_ID: getEnv('RAZORPAY_KEY_ID', ''),
  RAZORPAY_KEY_SECRET: getEnv('RAZORPAY_KEY_SECRET', ''),
  RAZORPAY_WEBHOOK_SECRET: getEnv('RAZORPAY_WEBHOOK_SECRET', ''),
};
