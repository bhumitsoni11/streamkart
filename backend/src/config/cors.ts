import { env } from '../config/env';

const staticAllowedOrigins = [
  'https://streamkart.in',
  'https://www.streamkart.in',
  'https://streamkart.vercel.app',
];

const devOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
];

export const getAllowedOrigins = (): string[] => {
  const origins = [...staticAllowedOrigins];
  if (env.NODE_ENV !== 'production') {
    origins.push(...devOrigins);
  }
  if (env.CLIENT_URL && !origins.includes(env.CLIENT_URL)) {
    origins.push(env.CLIENT_URL);
  }
  return origins;
};

export const isAllowedOrigin = (origin?: string): boolean => {
  if (!origin) return true;
  if (getAllowedOrigins().includes(origin)) return true;
  // Allow only StreamKart Vercel preview deployments, not arbitrary *.vercel.app sites
  if (/^https:\/\/streamkart(-[a-z0-9-]+)?\.vercel\.app$/i.test(origin)) {
    return true;
  }
  return false;
};

export const corsOriginValidator = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void
) => {
  if (isAllowedOrigin(origin)) {
    callback(null, true);
  } else {
    callback(new Error('Not allowed by CORS'));
  }
};
