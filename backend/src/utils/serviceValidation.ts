import crypto from 'crypto';
import {
  ENQUIRY_FIELD_TYPES,
  EnquiryFieldType,
  IServiceEnquiryField,
  IServiceFaq,
  IServiceProcessStep,
} from '../models/Service';
import { IEnquiryAttachment, IServiceEnquiry } from '../models/ServiceEnquiry';

export class ServiceValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const generateEnquiryNumber = (): string => {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ENQ-${year}-${suffix}`;
};

export const normalizeStringArray = (input: unknown, maxLen = 500, maxItems = 40): string[] => {
  if (!Array.isArray(input)) return [];
  const result: string[] = [];
  for (const raw of input) {
    const val = String(raw || '').trim();
    if (!val) continue;
    if (val.length > maxLen) {
      throw new ServiceValidationError(`List item cannot exceed ${maxLen} characters.`, 400);
    }
    result.push(val);
    if (result.length >= maxItems) break;
  }
  return result;
};

export const validateProcessSteps = (input: unknown): IServiceProcessStep[] => {
  if (input === undefined) return [];
  if (!Array.isArray(input)) {
    throw new ServiceValidationError('processSteps must be an array.', 400);
  }
  if (input.length > 20) {
    throw new ServiceValidationError('Maximum 20 process steps allowed.', 400);
  }

  return input.map((raw: any, idx: number) => {
    const title = String(raw?.title || '').trim();
    const description = String(raw?.description || '').trim();
    if (!title || !description) {
      throw new ServiceValidationError(`Process step ${idx + 1} requires title and description.`, 400);
    }
    return {
      stepNumber: Number(raw?.stepNumber) > 0 ? Number(raw.stepNumber) : idx + 1,
      title: title.slice(0, 160),
      description: description.slice(0, 1000),
    };
  });
};

export const validateServiceFaqs = (input: unknown): IServiceFaq[] => {
  if (input === undefined) return [];
  if (!Array.isArray(input)) {
    throw new ServiceValidationError('faqs must be an array.', 400);
  }
  if (input.length > 30) {
    throw new ServiceValidationError('Maximum 30 FAQs allowed.', 400);
  }

  return input.map((raw: any, idx: number) => {
    const question = String(raw?.question || '').trim();
    const answer = String(raw?.answer || '').trim();
    if (!question || !answer) {
      throw new ServiceValidationError(`FAQ #${idx + 1} requires question and answer.`, 400);
    }
    return {
      question: question.slice(0, 300),
      answer: answer.slice(0, 2000),
    };
  });
};

export const validateEnquiryFieldSchema = (input: unknown): IServiceEnquiryField[] => {
  if (input === undefined) return [];
  if (!Array.isArray(input)) {
    throw new ServiceValidationError('enquiryFieldSchema must be an array.', 400);
  }
  if (input.length > 25) {
    throw new ServiceValidationError('Maximum 25 custom enquiry fields allowed.', 400);
  }

  const seenKeys = new Set<string>();
  return input.map((raw: any, idx: number) => {
    const key = String(raw?.key || '').trim();
    const label = String(raw?.label || '').trim();
    const type = String(raw?.type || '').trim() as EnquiryFieldType;

    if (!key || !/^[a-zA-Z][a-zA-Z0-9_]{1,63}$/.test(key)) {
      throw new ServiceValidationError(
        `Enquiry field #${idx + 1} key must start with a letter and use alphanumeric/underscore characters.`,
        400
      );
    }
    if (seenKeys.has(key)) {
      throw new ServiceValidationError(`Duplicate enquiry field key '${key}'.`, 400);
    }
    seenKeys.add(key);

    if (!label) {
      throw new ServiceValidationError(`Enquiry field '${key}' requires a label.`, 400);
    }
    if (!(ENQUIRY_FIELD_TYPES as readonly string[]).includes(type)) {
      throw new ServiceValidationError(
        `Enquiry field '${key}' has unsupported type '${type}'.`,
        400
      );
    }

    const options = normalizeStringArray(raw?.options, 120, 30);
    if (type === 'select' && options.length === 0) {
      throw new ServiceValidationError(
        `Select field '${label}' must include at least one selectable option.`,
        400
      );
    }

    return {
      key,
      label: label.slice(0, 120),
      type,
      required: Boolean(raw?.required),
      options,
      placeholder: typeof raw?.placeholder === 'string' ? raw.placeholder.trim().slice(0, 200) : '',
      helperText: typeof raw?.helperText === 'string' ? raw.helperText.trim().slice(0, 300) : '',
    };
  });
};

export const validateDynamicEnquiryAnswers = (
  schemaFields: IServiceEnquiryField[] = [],
  rawAnswers: unknown
): Record<string, string | number> => {
  if (rawAnswers !== undefined && rawAnswers !== null && typeof rawAnswers !== 'object') {
    throw new ServiceValidationError('dynamicAnswers must be a JSON object.', 400);
  }

  const inputMap = (rawAnswers && !Array.isArray(rawAnswers) ? rawAnswers : {}) as Record<
    string,
    unknown
  >;
  const sanitized: Record<string, string | number> = {};

  for (const field of schemaFields) {
    const rawVal = inputMap[field.key];
    const isMissing =
      rawVal === undefined ||
      rawVal === null ||
      (typeof rawVal === 'string' && rawVal.trim() === '');

    if (isMissing) {
      if (field.required) {
        throw new ServiceValidationError(`Required field '${field.label}' is missing.`, 400);
      }
      continue;
    }

    if (field.type === 'number') {
      const num = Number(rawVal);
      if (!Number.isFinite(num)) {
        throw new ServiceValidationError(`Field '${field.label}' must be a valid number.`, 400);
      }
      sanitized[field.key] = num;
      continue;
    }

    const strVal = String(rawVal).trim();
    if (strVal.length > 4000) {
      throw new ServiceValidationError(
        `Field '${field.label}' exceeds maximum length of 4000 characters.`,
        400
      );
    }

    if (field.type === 'select') {
      const allowed = Array.isArray(field.options) ? field.options : [];
      if (!allowed.includes(strVal)) {
        throw new ServiceValidationError(
          `Invalid option selected for '${field.label}'.`,
          400
        );
      }
    }

    if (field.type === 'url') {
      let parsed: URL;
      try {
        parsed = new URL(strVal);
      } catch {
        throw new ServiceValidationError(`Field '${field.label}' must be a valid URL.`, 400);
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new ServiceValidationError(
          `Field '${field.label}' URL must use HTTP or HTTPS.`,
          400
        );
      }
    }

    sanitized[field.key] = strVal;
  }

  return sanitized;
};

export const sanitizeEnquiryForCustomer = (enquiryDoc: IServiceEnquiry | Record<string, any>) => {
  const plain =
    typeof (enquiryDoc as any).toObject === 'function'
      ? (enquiryDoc as any).toObject()
      : { ...enquiryDoc };

  delete plain.adminNotes;

  if (Array.isArray(plain.attachments)) {
    plain.attachments = plain.attachments.map((att: IEnquiryAttachment) => ({
      _id: att._id,
      originalFilename: att.originalFilename,
      mimeType: att.mimeType,
      fileSize: att.fileSize,
      uploadedAt: att.uploadedAt,
    }));
  }

  return plain;
};
