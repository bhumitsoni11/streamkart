import { Request, Response, NextFunction } from 'express';
import { firebaseAuth } from '../config/firebase';
import { User } from '../models/User';
import { sendError } from '../utils/response';
import { logger } from '../utils/logger';
import { env } from '../config/env';

export interface AuthRequest extends Request {
  user?: any;
  firebaseUser?: any;
}

const buildVerifiedEmail = (decodedToken: any): string | null => {
  if (typeof decodedToken?.email === 'string' && decodedToken.email.trim()) {
    return decodedToken.email.trim().toLowerCase();
  }
  if (typeof decodedToken?.phone_number === 'string' && decodedToken.phone_number.trim()) {
    // Deterministic non-colliding placeholder for Firebase Phone OTP accounts without an email
    return `phone.${decodedToken.uid}@phone.streamkart.invalid`;
  }
  return null;
};

export const authenticate = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return sendError(res, 'Authentication required. Bearer token missing.', 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token || token === 'TEST_TOKEN') {
      return sendError(res, 'Invalid or missing authentication token.', 401);
    }

    const decodedToken = await firebaseAuth.verifyIdToken(token);
    if (!decodedToken || !decodedToken.uid) {
      return sendError(res, 'Invalid authentication token.', 401);
    }

    req.firebaseUser = decodedToken;

    let user = await User.findOne({ firebaseUid: decodedToken.uid });

    if (!user) {
      const normalizedEmail = buildVerifiedEmail(decodedToken);
      if (!normalizedEmail) {
        return sendError(res, 'Authenticated token is missing a valid account identifier.', 401);
      }

      // Prevent account takeover / UID collision if an email already belongs to a different Firebase UID
      const existingByEmail = await User.findOne({ email: normalizedEmail });
      if (existingByEmail) {
        logger.warn(`Account collision blocked for UID ${decodedToken.uid} on existing email`);
        return sendError(
          res,
          'An account with this email already exists using a different sign-in method.',
          409
        );
      }

      const isAdmin = Boolean(
        decodedToken.email &&
          decodedToken.email_verified === true &&
          env.ADMIN_EMAIL &&
          decodedToken.email.trim().toLowerCase() === env.ADMIN_EMAIL.trim().toLowerCase()
      );

      user = await User.create({
        name: decodedToken.name || normalizedEmail.split('@')[0] || 'User',
        email: normalizedEmail,
        phone: decodedToken.phone_number || '',
        firebaseUid: decodedToken.uid,
        avatar: decodedToken.picture || '',
        isVerified: Boolean(decodedToken.email_verified),
        role: isAdmin ? 'admin' : 'user',
      });
    } else if (decodedToken.email_verified === true && !user.isVerified && user.verificationSource !== 'admin') {
      user.isVerified = true;
      await user.save();
    }

    // Check for active suspension
    if (user.suspensionExpiry && new Date(user.suspensionExpiry) > new Date()) {
      return sendError(
        res,
        `Your account is temporarily suspended due to poor reviews. It will be reactivated on ${new Date(user.suspensionExpiry).toLocaleString()}.`,
        403
      );
    }

    req.user = user;
    next();
  } catch (error: any) {
    logger.warn('Authentication verification failed:', error?.code || error?.message || 'unknown');
    return sendError(res, 'Invalid or expired token.', 401);
  }
};

