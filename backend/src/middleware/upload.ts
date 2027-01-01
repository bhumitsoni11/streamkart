import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { sendError } from '../utils/response';

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB ceiling; per-category limits enforced in fileValidation.ts

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

export const uploadSingleFile = (fieldName = 'file') => {
  const middleware = upload.single(fieldName);
  return (req: Request, res: Response, next: NextFunction) => {
    middleware(req, res, (err: any) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return sendError(res, 'Uploaded file exceeds the maximum allowed size.', 400);
          }
          return sendError(res, `Upload error: ${err.message}`, 400);
        }
        return sendError(res, err?.message || 'File upload failed.', 400);
      }
      next();
    });
  };
};
