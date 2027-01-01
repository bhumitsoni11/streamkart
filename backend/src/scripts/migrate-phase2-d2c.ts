import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Product } from '../models/Product';
import { Bundle } from '../models/Bundle';
import { Order } from '../models/Order';
import { BundleOrder } from '../models/BundleOrder';
import { Coupon } from '../models/Coupon';
import { CouponRedemption } from '../models/CouponRedemption';
import { DigitalAsset } from '../models/DigitalAsset';
import { LicenseKey } from '../models/LicenseKey';
import { OrderEntitlement } from '../models/OrderEntitlement';
import { PaymentTransaction } from '../models/PaymentTransaction';

export interface MigrationDryRunSummary {
  mode: 'dry-run' | 'apply';
  counts: Record<string, number>;
  pendingUpdates: {
    productsToTagLegacy: number;
    bundlesToTagLegacy: number;
    ordersToTagLegacy: number;
  };
  appliedUpdates: {
    productsTaggedLegacy: number;
    bundlesTaggedLegacy: number;
    ordersTaggedLegacy: number;
  };
  historicalCompatibility: {
    sampleOrdersReadable: number;
    sampleBundleOrdersReadable: number;
  };
}

/**
 * Idempotent Phase 2 non-destructive schema migration & historical compatibility verifier.
 * - Dry-run by default (never mutates database unless mode === 'apply').
 * - Never drops collections, deletes records, resets wallets, or alters prices/statuses.
 */
export const runPhase2Migration = async (mode: 'dry-run' | 'apply' = 'dry-run'): Promise<MigrationDryRunSummary> => {
  const [
    users,
    products,
    bundles,
    orders,
    bundleOrders,
    coupons,
    couponRedemptions,
    digitalAssets,
    licenseKeys,
    orderEntitlements,
    paymentTransactions,
    productsToTagLegacy,
    bundlesToTagLegacy,
    ordersToTagLegacy,
    sampleOrders,
    sampleBundleOrders,
  ] = await Promise.all([
    User.countDocuments(),
    Product.countDocuments(),
    Bundle.countDocuments(),
    Order.countDocuments(),
    BundleOrder.countDocuments(),
    Coupon.countDocuments(),
    CouponRedemption.countDocuments(),
    DigitalAsset.countDocuments(),
    LicenseKey.countDocuments(),
    OrderEntitlement.countDocuments(),
    PaymentTransaction.countDocuments(),
    Product.countDocuments({ seller: { $exists: true }, isLegacy: { $exists: false } }),
    Bundle.countDocuments({ seller: { $exists: true }, isLegacy: { $exists: false } }),
    Order.countDocuments({ seller: { $exists: true }, isLegacy: { $exists: false } }),
    Order.find().sort({ createdAt: -1 }).limit(10).populate('product', 'title price').lean(),
    BundleOrder.find().sort({ createdAt: -1 }).limit(10).populate('bundle', 'title bundlePrice').lean(),
  ]);

  const appliedUpdates = {
    productsTaggedLegacy: 0,
    bundlesTaggedLegacy: 0,
    ordersTaggedLegacy: 0,
  };

  if (mode === 'apply') {
    const [pRes, bRes, oRes] = await Promise.all([
      Product.updateMany(
        { seller: { $exists: true }, isLegacy: { $exists: false } },
        { $set: { isLegacy: true } }
      ),
      Bundle.updateMany(
        { seller: { $exists: true }, isLegacy: { $exists: false } },
        { $set: { isLegacy: true } }
      ),
      Order.updateMany(
        { seller: { $exists: true }, isLegacy: { $exists: false } },
        { $set: { isLegacy: true, orderType: 'legacy' } }
      ),
    ]);
    appliedUpdates.productsTaggedLegacy = pRes.modifiedCount || 0;
    appliedUpdates.bundlesTaggedLegacy = bRes.modifiedCount || 0;
    appliedUpdates.ordersTaggedLegacy = oRes.modifiedCount || 0;
  }

  return {
    mode,
    counts: {
      users,
      products,
      bundles,
      orders,
      bundleOrders,
      coupons,
      couponRedemptions,
      digitalAssets,
      licenseKeys,
      orderEntitlements,
      paymentTransactions,
    },
    pendingUpdates: {
      productsToTagLegacy,
      bundlesToTagLegacy,
      ordersToTagLegacy,
    },
    appliedUpdates,
    historicalCompatibility: {
      sampleOrdersReadable: sampleOrders.length,
      sampleBundleOrdersReadable: sampleBundleOrders.length,
    },
  };
};

if (require.main === module) {
  const isApply = process.argv.includes('--apply');
  const mode: 'dry-run' | 'apply' = isApply ? 'apply' : 'dry-run';

  (async () => {
    try {
      await connectDB();
      const summary = await runPhase2Migration(mode);
      console.log(JSON.stringify(summary, null, 2));
      await mongoose.disconnect();
      process.exit(0);
    } catch (err) {
      console.error('Migration script failed:', err);
      process.exit(1);
    }
  })();
}
