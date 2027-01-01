export const DURATION_TYPES = ['1_week', '1_month', 'lifetime'] as const;
export type DurationType = (typeof DURATION_TYPES)[number];

export const DELIVERY_TYPES = ['file', 'license', 'hosted_link', 'external_access'] as const;
export type DeliveryType = (typeof DELIVERY_TYPES)[number];

export const D2C_CATEGORIES = [
  'templates',
  'ui-kits',
  'codebases',
  'plugins',
  'ebooks',
  'assets',
  'software',
  'ai-tools',
  'education',
  'other',
] as const;

export const LEGACY_CATEGORIES = [
  'ott',
  'vpn',
  'cloud-storage',
  'music',
  'gaming',
] as const;

export const ALL_PRODUCT_CATEGORIES = [...D2C_CATEGORIES, ...LEGACY_CATEGORIES] as const;

export const BUNDLE_CATEGORIES = [
  'bundles',
  'templates-bundles',
  'software-bundles',
  'ai-tools-bundles',
  'custom-bundles',
  'ott-bundles',
  'gaming-bundles',
  'music-bundles',
] as const;

export interface AccessRulesInput {
  accessDurationDays?: number | null;
  maxDownloads?: number | null;
  allowDownload?: boolean;
  licenseType?: string;
  allowHostedLink?: boolean;
  limitations?: string;
}

export interface PurchaseOptionInput {
  durationType: DurationType;
  price: number;
  originalPrice?: number;
  enabled: boolean;
  deliveryType: DeliveryType;
  accessRules?: AccessRulesInput;
}

export const slugify = (text: string): string => {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
};

/**
 * Computes entitlement expiry strictly according to StreamKart D2C rules:
 * - '1_week': exactly 7 days (7 * 24h) from activation
 * - '1_month': 1 calendar month from activation (with month-end clamping, e.g. Jan 31 -> Feb 28/29)
 * - 'lifetime': null (no automatic expiration)
 */
export const calculateEntitlementExpiry = (
  startsAt: Date,
  durationType: DurationType
): Date | null => {
  const start = new Date(startsAt.getTime());
  if (Number.isNaN(start.getTime())) {
    throw new Error('Invalid activation start date.');
  }

  if (durationType === 'lifetime') {
    return null;
  }

  if (durationType === '1_week') {
    return new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  }

  if (durationType === '1_month') {
    const year = start.getUTCFullYear();
    const month = start.getUTCMonth();
    const day = start.getUTCDate();
    const hours = start.getUTCHours();
    const minutes = start.getUTCMinutes();
    const seconds = start.getUTCSeconds();
    const ms = start.getUTCMilliseconds();

    const targetMonth = month + 1;
    const targetYear = year + Math.floor(targetMonth / 12);
    const normalizedMonth = targetMonth % 12;

    // Last day of targetMonth in UTC
    const daysInTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(day, daysInTargetMonth);

    return new Date(Date.UTC(targetYear, normalizedMonth, clampedDay, hours, minutes, seconds, ms));
  }

  throw new Error(`Unsupported durationType: ${durationType}`);
};

export const validatePurchaseOptions = (options: unknown): PurchaseOptionInput[] => {
  if (!Array.isArray(options) || options.length === 0) {
    throw new Error('At least one purchase option is required.');
  }

  const seenDurations = new Set<string>();
  const normalized: PurchaseOptionInput[] = [];

  for (const raw of options) {
    if (!raw || typeof raw !== 'object') {
      throw new Error('Each purchase option must be an object.');
    }
    const opt = raw as Record<string, unknown>;

    if (!(DURATION_TYPES as readonly string[]).includes(String(opt.durationType))) {
      throw new Error(`Invalid durationType: ${String(opt.durationType)}. Must be 1_week, 1_month, or lifetime.`);
    }
    const durationType = opt.durationType as DurationType;

    if (seenDurations.has(durationType)) {
      throw new Error(`Duplicate purchase option durationType: ${durationType}.`);
    }
    seenDurations.add(durationType);

    const price = Number(opt.price);
    if (!Number.isFinite(price) || price < 0) {
      throw new Error(`Invalid price for purchase option ${durationType}.`);
    }

    let originalPrice: number | undefined;
    if (opt.originalPrice !== undefined && opt.originalPrice !== null && opt.originalPrice !== '') {
      originalPrice = Number(opt.originalPrice);
      if (!Number.isFinite(originalPrice) || originalPrice < 0) {
        throw new Error(`Invalid originalPrice for purchase option ${durationType}.`);
      }
      if (originalPrice < price) {
        throw new Error(`originalPrice cannot be less than price for ${durationType}.`);
      }
    }

    if (!(DELIVERY_TYPES as readonly string[]).includes(String(opt.deliveryType))) {
      throw new Error(
        `Invalid deliveryType for ${durationType}: ${String(opt.deliveryType)}. Must be file, license, hosted_link, or external_access.`
      );
    }

    const enabled = opt.enabled !== undefined ? Boolean(opt.enabled) : true;
    const rawRules = (opt.accessRules && typeof opt.accessRules === 'object' ? opt.accessRules : {}) as Record<
      string,
      unknown
    >;

    const maxDownloads =
      rawRules.maxDownloads !== undefined && rawRules.maxDownloads !== null
        ? Number(rawRules.maxDownloads)
        : null;
    if (maxDownloads !== null && (!Number.isInteger(maxDownloads) || maxDownloads < 1)) {
      throw new Error(`maxDownloads must be a positive integer for ${durationType}.`);
    }

    const accessDurationDays =
      rawRules.accessDurationDays !== undefined && rawRules.accessDurationDays !== null
        ? Number(rawRules.accessDurationDays)
        : durationType === '1_week'
        ? 7
        : durationType === '1_month'
        ? 30
        : null;

    if (accessDurationDays !== null && (!Number.isFinite(accessDurationDays) || accessDurationDays < 1)) {
      throw new Error(`accessDurationDays must be >= 1 for ${durationType}.`);
    }

    normalized.push({
      durationType,
      price,
      ...(originalPrice !== undefined ? { originalPrice } : {}),
      enabled,
      deliveryType: opt.deliveryType as DeliveryType,
      accessRules: {
        accessDurationDays: durationType === 'lifetime' ? null : accessDurationDays,
        maxDownloads,
        allowDownload:
          rawRules.allowDownload !== undefined
            ? Boolean(rawRules.allowDownload)
            : opt.deliveryType === 'file',
        licenseType: typeof rawRules.licenseType === 'string' ? rawRules.licenseType.trim() : '',
        allowHostedLink:
          rawRules.allowHostedLink !== undefined
            ? Boolean(rawRules.allowHostedLink)
            : opt.deliveryType === 'hosted_link',
        limitations: typeof rawRules.limitations === 'string' ? rawRules.limitations.trim().slice(0, 500) : '',
      },
    });
  }

  return normalized;
};

export const resolveProductOptionForCheckout = (
  product: {
    price?: number;
    originalPrice?: number;
    purchaseOptions?: PurchaseOptionInput[];
    isLegacy?: boolean;
  },
  requestedDuration?: string
): {
  durationType: DurationType;
  price: number;
  originalPrice?: number;
  deliveryType: DeliveryType;
  accessRules: AccessRulesInput;
} => {
  const options = Array.isArray(product.purchaseOptions) ? product.purchaseOptions : [];

  if (options.length > 0) {
    if (!requestedDuration || !(DURATION_TYPES as readonly string[]).includes(requestedDuration)) {
      throw new Error('A valid purchase duration (1_week, 1_month, or lifetime) is required.');
    }

    const matched = options.find((o) => o.durationType === requestedDuration);
    if (!matched) {
      throw new Error(`Purchase option '${requestedDuration}' is not configured for this product.`);
    }
    if (!matched.enabled) {
      throw new Error(`Purchase option '${requestedDuration}' is currently disabled for this product.`);
    }

    return {
      durationType: matched.durationType,
      price: matched.price,
      originalPrice: matched.originalPrice,
      deliveryType: matched.deliveryType,
      accessRules: matched.accessRules || {},
    };
  }

  // Backward-compatible fallback for legacy products without purchaseOptions
  if (typeof product.price !== 'number' || !Number.isFinite(product.price) || product.price < 0) {
    throw new Error('Product does not have valid pricing configured.');
  }

  const fallbackDuration: DurationType =
    requestedDuration && (DURATION_TYPES as readonly string[]).includes(requestedDuration)
      ? (requestedDuration as DurationType)
      : '1_month';

  return {
    durationType: fallbackDuration,
    price: product.price,
    originalPrice: product.originalPrice,
    deliveryType: 'external_access',
    accessRules: {},
  };
};

export interface BundleOptionCheckoutResolution {
  durationType: DurationType;
  price: number;
  originalPrice?: number;
  isD2CBundle: boolean;
  includedProductIds: string[];
}

export const resolveBundleOptionForCheckout = (
  bundle: {
    bundlePrice?: number;
    originalPrice?: number;
    includedProducts?: Array<{ product?: any }>;
    purchaseOptions?: Array<{
      durationType: DurationType;
      price: number;
      originalPrice?: number;
      enabled: boolean;
    }>;
    isLegacy?: boolean;
  },
  requestedDuration?: string
): BundleOptionCheckoutResolution => {
  const options = Array.isArray(bundle.purchaseOptions) ? bundle.purchaseOptions : [];
  const includedProductIds = Array.isArray(bundle.includedProducts)
    ? bundle.includedProducts
        .map((entry) => entry?.product?._id?.toString?.() || entry?.product?.toString?.())
        .filter((id): id is string => Boolean(id))
    : [];

  if (options.length > 0) {
    if (!requestedDuration || !(DURATION_TYPES as readonly string[]).includes(requestedDuration)) {
      throw new Error('A valid bundle purchase duration (1_week, 1_month, or lifetime) is required.');
    }

    const matched = options.find((o) => o.durationType === requestedDuration);
    if (!matched) {
      throw new Error(`Purchase option '${requestedDuration}' is not configured for this bundle.`);
    }
    if (!matched.enabled) {
      throw new Error(`Purchase option '${requestedDuration}' is currently disabled for this bundle.`);
    }

    return {
      durationType: matched.durationType,
      price: matched.price,
      originalPrice: matched.originalPrice,
      isD2CBundle: includedProductIds.length > 0,
      includedProductIds,
    };
  }

  if (typeof bundle.bundlePrice !== 'number' || !Number.isFinite(bundle.bundlePrice) || bundle.bundlePrice < 0) {
    throw new Error('Bundle does not have valid pricing configured.');
  }

  const fallbackDuration: DurationType =
    requestedDuration && (DURATION_TYPES as readonly string[]).includes(requestedDuration)
      ? (requestedDuration as DurationType)
      : '1_month';

  return {
    durationType: fallbackDuration,
    price: bundle.bundlePrice,
    originalPrice: bundle.originalPrice,
    isD2CBundle: includedProductIds.length > 0,
    includedProductIds,
  };
};
