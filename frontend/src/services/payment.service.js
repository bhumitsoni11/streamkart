import { apiGet, apiPost } from './api';

let razorpayScriptPromise = null;

export const loadRazorpayScript = () => {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve(true);
  }
  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(false);
      return;
    }
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
};

export const createRazorpayOrder = (payload) =>
  apiPost('/payments/razorpay/create-order', payload);

export const verifyRazorpayPayment = (payload) =>
  apiPost('/payments/razorpay/verify', payload);

export const reportRazorpayFailure = (payload) =>
  apiPost('/payments/razorpay/failed', payload);

export const getRazorpayOrderStatus = (orderId) =>
  apiGet(`/payments/razorpay/orders/${orderId}`);
