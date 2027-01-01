import { Link } from 'react-router-dom';
import { HiExclamationCircle } from 'react-icons/hi';
import Button from '../../components/ui/Button';

const PaymentCancel = () => {
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-8 max-w-md w-full text-center">
        <div className="h-12 w-12 bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#EF4444] rounded-lg flex items-center justify-center mx-auto mb-5">
          <HiExclamationCircle className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-[#F4F4F5] mb-2">Payment Cancelled</h2>
        <p className="text-sm text-[#A1A1AA] mb-6 leading-relaxed">
          Your Razorpay checkout session was cancelled before completion. Your cart items are still saved so you can try again anytime.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <Link to="/cart" className="flex-1">
            <Button size="md" className="w-full">
              Return to Cart
            </Button>
          </Link>
          <Link to="/products" className="flex-1">
            <Button variant="secondary" size="md" className="w-full">
              Browse Products
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default PaymentCancel;
