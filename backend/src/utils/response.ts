import { Response } from 'express';
import { logger } from './logger';

export const sendSuccess = (res: Response, data: any, message = 'Success', statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

export const sendError = (res: Response, message = 'Server Error', statusCode = 500, errors?: any) => {
  const isProd = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    logger.error('Backend 5xx error:', message, errors || '');
  }

  const clientMessage = isProd && statusCode >= 500 ? 'Internal Server Error' : message;

  return res.status(statusCode).json({
    success: false,
    message: clientMessage,
    ...(isProd && statusCode >= 500 ? {} : errors !== undefined ? { errors } : {}),
  });
};

export const sendPaginated = (
  res: Response,
  data: any[],
  page: number,
  limit: number,
  total: number,
  message = 'Success'
) => {
  return res.status(200).json({
    success: true,
    message,
    data,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  });
};
